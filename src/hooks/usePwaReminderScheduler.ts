import { useEffect } from 'react';
import { getNotificationPermission, showAppNotification } from '@/services/notificationService';

interface StoredExam {
  id: string;
  name: string;
  subject?: string;
  date: string; // YYYY-MM-DD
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
    localStorage.setItem(NOTIFIED_EXAMS_KEY, JSON.stringify(map));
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
      // Prune entries from previous days so storage stays tiny.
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
 * Pure client-side PWA reminder checker (zero server/database cost).
 * Fires deduplicated native OS tray notifications for saved exams due today or tomorrow
 * whenever the PWA opens or returns to the foreground.
 */
export function usePwaReminderScheduler(): void {
  useEffect(() => {
    checkDueExamReminders();
    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        checkDueExamReminders();
      }
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);
}
