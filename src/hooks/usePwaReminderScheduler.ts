import { useEffect } from 'react';
import { getNotificationPermission, scheduleBackgroundTimerNotification, sendPeriodAttendanceNotification, showAppNotification } from '@/services/notificationService';
import { getAttendancePercent, getClassesMustAttend, getTodayWeekday, parseTimeSlotStartMinutes, readAttendanceState } from '@/features/academic/logic/attendanceTrackerStore';
import {
  DEFAULT_FOCUS_RUNTIME,
  DEFAULT_FOCUS_SETTINGS,
  PHASE_LABEL,
  type FocusRuntimeState,
  type FocusSession,
  type FocusSettings,
} from '@/features/productivity/logic/focusModeTypes';

interface StoredExam {
  id: string;
  name: string;
  subject?: string;
  date: string; // YYYY-MM-DD
}

function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Non-fatal in private browsing or when storage quota is full
  }
}

const NOTIFIED_EXAMS_KEY = 'ar-notified-exams-v1';

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function readNotifiedSet(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_EXAMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveNotifiedSet(map: Record<string, string>): void {
  try {
    safeSetStorage(NOTIFIED_EXAMS_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal.
  }
}

function checkDueExamReminders(): void {
  if (getNotificationPermission() !== 'granted') return;

  try {
    const raw = localStorage.getItem('ar-exam-countdowns');
    if (!raw) return;
    const exams = JSON.parse(raw) as StoredExam[];
    if (!Array.isArray(exams) || exams.length === 0) return;

    const now = new Date();
    const today = localDateKey(now);
    const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrow = localDateKey(tomorrowDate);

    const notified = readNotifiedSet();
    let changed = false;

    for (const exam of exams) {
      if (!exam || typeof exam.id !== 'string' || typeof exam.date !== 'string') continue;
      if (exam.date !== today && exam.date !== tomorrow) continue;

      const dedupeKey = `${exam.id}:${today}`;
      if (notified[dedupeKey]) continue;

      const label = exam.date === today ? `Exam today: ${exam.name}` : `Exam tomorrow: ${exam.name}`;
      void showAppNotification({
        title: label,
        body: exam.subject?.trim() || 'Stay focused — you’ve got this!',
        tag: `ar-exam-${exam.id}-${today}`,
        url: '/productivity/exam-countdown',
        category: 'exams',
      });

      notified[dedupeKey] = today;
      changed = true;
    }

    if (changed) {
      const pruned: Record<string, string> = {};
      for (const [k, v] of Object.entries(notified)) {
        if (v === today) pruned[k] = v;
      }
      saveNotifiedSet(pruned);
    }
  } catch {
    // Ignore malformed localStorage data.
  }
}

/**
 * Global Focus Mode completion catch-up.
 * If the student started a Focus session and navigated to another page (e.g. PDF Reader)
 * or closed/reopened the PWA after the timer finished, this immediately logs the completed
 * session, resets runtime cleanly, and delivers the native OS tray notification.
 */
function checkCompletedFocusSession(): void {
  if (typeof window === 'undefined') return;
  // Let FocusModePage handle its own live completion when currently open on screen.
  if (window.location.pathname === '/productivity/focus-mode' && document.visibilityState === 'visible') {
    return;
  }

  try {
    const rawRuntime = localStorage.getItem('ar-focus-runtime');
    if (!rawRuntime) return;
    const runtime = JSON.parse(rawRuntime) as Partial<FocusRuntimeState>;
    if (runtime.status !== 'running' || typeof runtime.targetEnd !== 'number') return;
    if (Date.now() < runtime.targetEnd) return;

    const phase = runtime.phase ?? 'work';
    let settings: FocusSettings = DEFAULT_FOCUS_SETTINGS;
    try {
      const rawSettings = localStorage.getItem('ar-focus-settings');
      if (rawSettings) settings = { ...DEFAULT_FOCUS_SETTINGS, ...(JSON.parse(rawSettings) as Partial<FocusSettings>) };
    } catch {
      settings = DEFAULT_FOCUS_SETTINGS;
    }

    const minutes =
      phase === 'work'
        ? settings.workMinutes
        : phase === 'short-break'
          ? settings.shortBreakMinutes
          : settings.longBreakMinutes;

    const label = phase === 'work' ? (runtime.label?.trim() || 'Focus session') : PHASE_LABEL[phase];

    // Log the completed session so study minutes & streaks are never lost.
    let existing: FocusSession[] = [];
    try {
      const rawSessions = localStorage.getItem('ar-focus-sessions');
      const parsed = rawSessions ? (JSON.parse(rawSessions) as unknown) : [];
      if (Array.isArray(parsed)) existing = parsed as FocusSession[];
    } catch {
      existing = [];
    }
    const nextSessions: FocusSession[] = [
      {
        id: crypto.randomUUID(),
        label,
        minutes,
        phase,
        completedAt: new Date(runtime.targetEnd).toISOString(),
      },
      ...(Array.isArray(existing) ? existing : []),
    ].slice(0, 100);
    safeSetStorage('ar-focus-sessions', JSON.stringify(nextSessions));
    safeSetStorage('ar-focus-runtime', JSON.stringify(DEFAULT_FOCUS_RUNTIME));

    if (getNotificationPermission() === 'granted') {
      void showAppNotification({
        title: `${label} complete!`,
        body: phase === 'work'
          ? `Nice work — ${minutes} min logged to your study progress.`
          : 'Break is over — ready for your next focus sprint?',
        tag: 'ar-focus-complete',
        url: '/productivity/focus-mode',
        category: 'focus',
        renotify: true,
        requireInteraction: true,
      });
    }
  } catch {
    // Ignore malformed localStorage data.
  }
}

/**
 * Pure client-side PWA reminder & background focus catch-up monitor (zero server/database cost).
 */

function checkCompletedPomodoroSession(): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/productivity/pomodoro-timer' && document.visibilityState === 'visible') {
    return;
  }
  try {
    const raw = localStorage.getItem('ar-pomodoro-runtime');
    if (!raw) return;
    const runtime = JSON.parse(raw) as { status?: string; mode?: string; targetEnd?: number | null };
    if (runtime.status !== 'running' || typeof runtime.targetEnd !== 'number') return;
    if (Date.now() < runtime.targetEnd) return;

    const wasWork = runtime.mode !== 'break';
    if (wasWork) {
      const today = localDateKey(new Date(runtime.targetEnd));
      let stats: Record<string, number> = {};
      try {
        const rawStats = localStorage.getItem('ar-pomodoro-stats');
        const parsed = rawStats ? (JSON.parse(rawStats) as unknown) : {};
        if (parsed && typeof parsed === 'object') stats = parsed as Record<string, number>;
      } catch {
        stats = {};
      }
      stats[today] = (stats[today] ?? 0) + 1;
      safeSetStorage('ar-pomodoro-stats', JSON.stringify(stats));
    }
    safeSetStorage('ar-pomodoro-runtime', JSON.stringify({ status: 'idle', mode: wasWork ? 'break' : 'work', targetEnd: null, secondsLeft: 0 }));

    if (getNotificationPermission() === 'granted') {
      void showAppNotification({
        title: wasWork ? 'Pomodoro complete' : 'Break over',
        body: wasWork ? 'Session logged — take a short break.' : 'Ready for your next Pomodoro?',
        tag: 'ar-pomodoro-complete',
        url: '/productivity/pomodoro-timer',
        category: 'focus',
        renotify: true,
      });
    }
  } catch {
    // Ignore malformed localStorage data.
  }
}

const NOTIFIED_ATTENDANCE_KEY = 'ar-notified-attendance-date-v1';

function checkAttendanceShortageReminder(): void {
  if (getNotificationPermission() !== 'granted') return;
  try {
    const today = localDateKey(new Date());
    if (localStorage.getItem(NOTIFIED_ATTENDANCE_KEY) === today) return;

    const { subjects, targetPercent } = readAttendanceState();
    const lowSubjects = subjects
      .filter((s) => s.total > 0 && getAttendancePercent(s.attended, s.total) < targetPercent)
      .sort((a, b) => getAttendancePercent(a.attended, a.total) - getAttendancePercent(b.attended, b.total));

    if (lowSubjects.length === 0) return;

    const worst = lowSubjects[0];
    const pct = getAttendancePercent(worst.attended, worst.total).toFixed(1);
    const mustAttend = getClassesMustAttend(worst.attended, worst.total, targetPercent);
    const body =
      lowSubjects.length === 1
        ? `${worst.name} is at ${pct}% — attend the next ${mustAttend} ${mustAttend === 1 ? 'class' : 'classes'} to reach ${targetPercent}%.`
        : `${worst.name} (${pct}%) and ${lowSubjects.length - 1} other ${lowSubjects.length - 1 === 1 ? 'subject are' : 'subjects are'} below ${targetPercent}%.`;

    safeSetStorage(NOTIFIED_ATTENDANCE_KEY, today);
    void showAppNotification({
      title: 'Attendance alert',
      body,
      tag: 'ar-attendance-shortage',
      url: '/academic-tools/attendance-calculator',
      category: 'exams',
    });
  } catch {
    // Non-fatal.
  }
}

const NOTIFIED_PERIODS_KEY = 'ar-notified-periods-v1';

function checkAndSchedulePeriodReminders(): void {
  if (getNotificationPermission() !== 'granted') return;
  try {
    const todayWeekday = getTodayWeekday();
    if (!todayWeekday) return;
    const now = new Date();
    const todayKey = localDateKey(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    let notifiedMap: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(NOTIFIED_PERIODS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') notifiedMap = parsed as Record<string, string>;
      }
    } catch {
      notifiedMap = {};
    }

    const { subjects } = readAttendanceState();
    let changed = false;

    for (const subject of subjects) {
      if (subject.days.length > 0 && !subject.days.includes(todayWeekday)) continue;
      const startMinutes = parseTimeSlotStartMinutes(subject.timeSlot);
      if (startMinutes === null) continue;

      const alreadyMarkedToday = subject.history.some((h) => h.date === todayKey);
      if (alreadyMarkedToday) continue;

      const dedupeKey = `${subject.id}:${todayKey}`;
      if (notifiedMap[dedupeKey]) continue;

      const diffMin = startMinutes - nowMinutes;

      // Within 5 min before start up to 45 min after start -> notify immediately with Present/Absent buttons.
      if (diffMin <= 5 && diffMin >= -45) {
        notifiedMap[dedupeKey] = now.toISOString();
        changed = true;
        void sendPeriodAttendanceNotification({
          subjectId: subject.id,
          subjectName: subject.name,
          timeSlot: subject.timeSlot,
        });
      } else if (diffMin > 5 && diffMin <= 12 * 60) {
        // Upcoming period later today -> schedule inside Service Worker so it fires on time even if minimized.
        const fireDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          Math.floor(startMinutes / 60),
          startMinutes % 60,
          0,
          0
        );
        const slotPrefix = subject.timeSlot ? `${subject.timeSlot} · ` : '';
        void scheduleBackgroundTimerNotification({
          id: `period-${subject.id}-${todayKey}`,
          fireAt: fireDate.getTime(),
          title: `${subject.name} · Period`,
          body: `${slotPrefix}Tap Present or Absent right here.`,
          url: '/academic-tools/attendance-calculator',
          tag: `ar-period-${subject.id}`,
          actions: [
            { action: 'attendance-present', title: '✓ Present' },
            { action: 'attendance-absent', title: '✗ Absent' },
          ],
          data: {
            subjectId: subject.id,
            subjectName: subject.name,
          },
        });
      }
    }

    if (changed) {
      try {
        const pruned: Record<string, string> = {};
        for (const [k, v] of Object.entries(notifiedMap)) {
          if (k.endsWith(`:${todayKey}`)) pruned[k] = v;
        }
        safeSetStorage(NOTIFIED_PERIODS_KEY, JSON.stringify(pruned));
      } catch {
        // Non-fatal.
      }
    }
  } catch {
    // Non-fatal.
  }
}

export function usePwaReminderScheduler(): void {
  useEffect(() => {
    checkDueExamReminders();
    checkAttendanceShortageReminder();
    checkAndSchedulePeriodReminders();
    checkCompletedFocusSession();
    checkCompletedPomodoroSession();

    const intervalId = window.setInterval(() => { checkCompletedFocusSession(); checkCompletedPomodoroSession(); checkAndSchedulePeriodReminders(); }, 15000);
    const onAttendanceUpdate = () => checkAndSchedulePeriodReminders();
    window.addEventListener('ar-attendance-tracker-updated', onAttendanceUpdate);

    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        checkDueExamReminders();
        checkAttendanceShortageReminder();
        checkAndSchedulePeriodReminders();
        checkCompletedFocusSession();
        checkCompletedPomodoroSession();
      }
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('ar-attendance-tracker-updated', onAttendanceUpdate);
    };
  }, []);
}
