package app.vercel.allrounderhelper

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.IconCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * Receives scheduled AlarmManager intents AND native `✓ Present` / `✗ Absent`
 * notification-tray actions, rendering WhatsApp-style native Android heads-up
 * notifications with full-color circular app logo on the left (MessagingStyle),
 * warm amber brand accent, monochrome status-bar icon, and zero Chrome clutter.
 */
class NotificationAlarmReceiver : BroadcastReceiver() {

    companion object {
        const val CHANNEL_ID = "allrounder_alerts"
        const val EXTRA_TITLE = "extra_title"
        const val EXTRA_BODY = "extra_body"
        const val EXTRA_URL = "extra_url"
        const val EXTRA_TAG = "extra_tag"
        const val EXTRA_NAV_URL = "extra_nav_url"
        const val EXTRA_SUBJECT_ID = "extra_subject_id"
        const val EXTRA_SUBJECT_NAME = "extra_subject_name"
        const val EXTRA_ATTENDANCE_STATUS = "extra_attendance_status"
        const val EXTRA_NOTIF_ID = "extra_notif_id"

        const val ACTION_MARK_ATTENDANCE = "app.vercel.allrounderhelper.ACTION_MARK_ATTENDANCE"
        private const val PREFS_NAME = "ar_native_bridge_prefs"
        private const val KEY_PENDING_MARKS = "pending_attendance_marks"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                    val channel = NotificationChannel(
                        CHANNEL_ID,
                        "ALLROUNDER HELPER Alerts",
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        description = "Exam, period attendance, and focus timer reminders"
                        enableVibration(true)
                    }
                    nm.createNotificationChannel(channel)
                }
            }
        }

        fun enqueueAttendanceMark(context: Context, subjectId: String, status: String) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val existingRaw = prefs.getString(KEY_PENDING_MARKS, "[]") ?: "[]"
            val arr = try {
                JSONArray(existingRaw)
            } catch (_: Exception) {
                JSONArray()
            }
            val item = JSONObject().apply {
                put("subjectId", subjectId)
                put("status", status)
            }
            arr.put(item)
            prefs.edit().putString(KEY_PENDING_MARKS, arr.toString()).apply()
        }

        fun drainPendingAttendanceMarks(context: Context): List<Pair<String, String>> {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val existingRaw = prefs.getString(KEY_PENDING_MARKS, null) ?: return emptyList()
            prefs.edit().remove(KEY_PENDING_MARKS).apply()
            val out = mutableListOf<Pair<String, String>>()
            try {
                val arr = JSONArray(existingRaw)
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val sid = obj.optString("subjectId", "")
                    val st = obj.optString("status", "")
                    if (sid.isNotBlank() && (st == "present" || st == "absent")) {
                        out.add(sid to st)
                    }
                }
            } catch (_: Exception) {
                // Non-fatal
            }
            return out
        }

        private fun createLogoAvatarBitmap(context: Context): Bitmap? {
            return try {
                val drawable = ContextCompat.getDrawable(context, R.mipmap.ic_launcher_round)
                    ?: ContextCompat.getDrawable(context, R.mipmap.ic_launcher)
                    ?: return null
                val size = 192
                val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bitmap)
                val radius = size / 2f
                val clipPath = Path().apply {
                    addCircle(radius, radius, radius, Path.Direction.CW)
                }
                canvas.clipPath(clipPath)
                val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.parseColor("#0B1220")
                    style = Paint.Style.FILL
                }
                canvas.drawCircle(radius, radius, radius, bgPaint)
                val inset = 16
                drawable.setBounds(inset, inset, size - inset, size - inset)
                drawable.draw(canvas)
                bitmap
            } catch (_: Exception) {
                null
            }
        }

        fun postNativeNotification(
            context: Context,
            title: String,
            body: String,
            url: String,
            tag: String,
            subjectId: String = "",
            subjectName: String = ""
        ): Boolean {
            ensureChannel(context)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) return false
            }

            val safeUrl = if (url.startsWith("/")) url else "/"
            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_NAV_URL, safeUrl)
            }
            val requestCode = (tag.hashCode() and 0x7fffffff)
            val pendingIntent = PendingIntent.getActivity(
                context,
                requestCode,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val safeTitle = title.ifBlank { "ALLROUNDER HELPER" }
            val avatarBitmap = createLogoAvatarBitmap(context)
            val senderBuilder = Person.Builder()
                .setName(safeTitle)
                .setKey("allrounder_sender")
            if (avatarBitmap != null) {
                senderBuilder.setIcon(IconCompat.createWithBitmap(avatarBitmap))
            }
            val sender = senderBuilder.build()
            val selfUser = Person.Builder()
                .setName("You")
                .setKey("allrounder_self")
                .build()

            val messagingStyle = NotificationCompat.MessagingStyle(selfUser)
                .addMessage(body, System.currentTimeMillis(), sender)

            val builder = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_allrounder)
                .setColor(Color.parseColor("#F59E0B"))
                .setContentTitle(safeTitle)
                .setContentText(body)
                .setStyle(messagingStyle)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            if (avatarBitmap != null) {
                builder.setLargeIcon(avatarBitmap)
            }

            // Attach WhatsApp-style 1-tap Present / Absent buttons for period notifications.
            if (subjectId.isNotBlank()) {
                val presentIntent = Intent(context, NotificationAlarmReceiver::class.java).apply {
                    action = ACTION_MARK_ATTENDANCE
                    putExtra(EXTRA_SUBJECT_ID, subjectId)
                    putExtra(EXTRA_SUBJECT_NAME, subjectName.ifBlank { safeTitle })
                    putExtra(EXTRA_ATTENDANCE_STATUS, "present")
                    putExtra(EXTRA_NOTIF_ID, requestCode)
                }
                val absentIntent = Intent(context, NotificationAlarmReceiver::class.java).apply {
                    action = ACTION_MARK_ATTENDANCE
                    putExtra(EXTRA_SUBJECT_ID, subjectId)
                    putExtra(EXTRA_SUBJECT_NAME, subjectName.ifBlank { safeTitle })
                    putExtra(EXTRA_ATTENDANCE_STATUS, "absent")
                    putExtra(EXTRA_NOTIF_ID, requestCode)
                }
                val presentPi = PendingIntent.getBroadcast(
                    context,
                    (requestCode * 31 + 1) and 0x7fffffff,
                    presentIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val absentPi = PendingIntent.getBroadcast(
                    context,
                    (requestCode * 31 + 2) and 0x7fffffff,
                    absentIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                builder.addAction(0, "✓ Present", presentPi)
                builder.addAction(0, "✗ Absent", absentPi)
            }

            return try {
                NotificationManagerCompat.from(context).notify(requestCode, builder.build())
                true
            } catch (_: SecurityException) {
                false
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_MARK_ATTENDANCE) {
            val subjectId = intent.getStringExtra(EXTRA_SUBJECT_ID) ?: return
            val subjectName = intent.getStringExtra(EXTRA_SUBJECT_NAME) ?: "Class"
            val status = intent.getStringExtra(EXTRA_ATTENDANCE_STATUS) ?: return
            val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)
            if (notifId != 0) {
                NotificationManagerCompat.from(context).cancel(notifId)
            }
            enqueueAttendanceMark(context, subjectId, status)
            val label = if (status == "present") "✓ Marked Present" else "✗ Marked Absent"
            postNativeNotification(
                context = context,
                title = "$label · $subjectName",
                body = "Saved to your Attendance Tracker.",
                url = "/academic-tools/attendance-calculator",
                tag = "ar-attendance-confirm-$subjectId"
            )
            return
        }

        val title = intent.getStringExtra(EXTRA_TITLE) ?: "ALLROUNDER HELPER"
        val body = intent.getStringExtra(EXTRA_BODY) ?: return
        val url = intent.getStringExtra(EXTRA_URL) ?: "/"
        val tag = intent.getStringExtra(EXTRA_TAG) ?: "ar-scheduled-${System.currentTimeMillis()}"
        val subjectId = intent.getStringExtra(EXTRA_SUBJECT_ID) ?: ""
        val subjectName = intent.getStringExtra(EXTRA_SUBJECT_NAME) ?: ""
        postNativeNotification(context, title, body, url, tag, subjectId, subjectName)
    }
}
