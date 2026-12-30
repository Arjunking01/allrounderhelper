import { useCallback, useEffect, useState } from 'react';
import { localStorageService } from '@/services/localStorageService';

export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
export const ALL_WEEKDAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface AttendanceLogEntry {
  date: string; // YYYY-MM-DD (local)
  status: 'present' | 'absent';
  timestamp: number;
}

export interface AttendanceSubject {
  id: string;
  name: string;
  code?: string;
  attended: number;
  total: number;
  days: Weekday[];
  timeSlot?: string;
  history: AttendanceLogEntry[];
}

export interface AttendanceTrackerState {
  targetPercent: number;
  subjects: AttendanceSubject[];
}

const STORAGE_KEY = 'ar-attendance-tracker-v1';
const SYNC_EVENT = 'ar-attendance-tracker-updated';

const DEFAULT_STATE: AttendanceTrackerState = {
  targetPercent: 75,
  subjects: [],
};

export function getLocalDateStr(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function getTodayWeekday(now: Date = new Date()): Weekday | null {
  const dayMap: Record<number, Weekday | null> = {
    0: null, // Sunday
    1: 'Mon',
    2: 'Tue',
    3: 'Wed',
    4: 'Thu',
    5: 'Fri',
    6: 'Sat',
  };
  return dayMap[now.getDay()] ?? null;
}

export function normalizeWeekday(raw: string): Weekday | null {
  const key = raw.trim().toLowerCase().slice(0, 3);
  const map: Record<string, Weekday> = {
    mon: 'Mon',
    tue: 'Tue',
    wed: 'Wed',
    thu: 'Thu',
    fri: 'Fri',
    sat: 'Sat',
  };
  return map[key] ?? null;
}

export function getAttendancePercent(attended: number, total: number): number {
  if (total <= 0) return 0;
  return (attended / total) * 100;
}

/**
 * Exact integer number of consecutive upcoming classes a student can skip
 * while staying >= targetPercent.
 */
export function getClassesCanSkip(attended: number, total: number, targetPercent: number): number {
  if (total <= 0 || targetPercent <= 0 || targetPercent >= 100) return 0;
  const pct = (attended / total) * 100;
  if (pct < targetPercent) return 0;
  const targetRatio = targetPercent / 100;
  const maxTotal = Math.floor(attended / targetRatio);
  return Math.max(0, maxTotal - total);
}

/**
 * Exact integer number of consecutive upcoming classes a student must attend
 * to reach >= targetPercent.
 */
export function getClassesMustAttend(attended: number, total: number, targetPercent: number): number {
  if (targetPercent <= 0) return 0;
  if (targetPercent >= 100) return total > attended ? Number.POSITIVE_INFINITY : 0;
  if (total === 0) return 0;
  const pct = (attended / total) * 100;
  if (pct >= targetPercent) return 0;
  const targetRatio = targetPercent / 100;
  const needed = Math.ceil((targetRatio * total - attended) / (1 - targetRatio));
  return Math.max(0, needed);
}

export function getOverallAttendance(subjects: AttendanceSubject[], targetPercent: number) {
  let attended = 0;
  let total = 0;
  let shortageCount = 0;
  let safeCount = 0;
  for (const s of subjects) {
    attended += s.attended;
    total += s.total;
    if (s.total > 0) {
      if (getAttendancePercent(s.attended, s.total) < targetPercent) {
        shortageCount += 1;
      } else {
        safeCount += 1;
      }
    }
  }
  const percent = getAttendancePercent(attended, total);
  return {
    attended,
    total,
    percent,
    canSkip: getClassesCanSkip(attended, total, targetPercent),
    mustAttend: getClassesMustAttend(attended, total, targetPercent),
    shortageCount,
    safeCount,
  };
}

export function readAttendanceState(): AttendanceTrackerState {
  const stored = localStorageService.get<AttendanceTrackerState>(STORAGE_KEY, DEFAULT_STATE);
  if (!stored || !Array.isArray(stored.subjects)) {
    return DEFAULT_STATE;
  }
  const target =
    typeof stored.targetPercent === 'number' && stored.targetPercent >= 1 && stored.targetPercent <= 99
      ? stored.targetPercent
      : 75;
  return {
    targetPercent: target,
    subjects: stored.subjects,
  };
}

export function writeAttendanceState(next: AttendanceTrackerState): void {
  localStorageService.set(STORAGE_KEY, next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  }
}

export function makeSubjectId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return `subj-${slug || 'class'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface TimetableImportSubjectInput {
  name: string;
  code?: string;
  days?: string[];
  timeSlot?: string;
}

export interface TimetableImportResult {
  added: number;
  updated: number;
  deduplicated: number;
  warnings: string[];
  previousSnapshot: AttendanceTrackerState;
  appliedSubjects: AttendanceSubject[];
}

/**
 * Double-checks, deduplicates, normalizes weekdays, and saves AI-extracted
 * timetable subjects into localStorage, returning a reversible snapshot.
 */
export function importTimetableSubjects(
  rawSubjects: TimetableImportSubjectInput[],
  targetPercent?: number
): TimetableImportResult {
  const previousSnapshot = readAttendanceState();
  const warnings: string[] = [];
  let deduplicated = 0;

  // Step 1: Normalize & deduplicate incoming subjects by lowercased name.
  const mergedIncoming = new Map<
    string,
    { name: string; code?: string; days: Set<Weekday>; timeSlots: Set<string> }
  >();

  for (const item of rawSubjects) {
    const cleanName = typeof item.name === 'string' ? item.name.trim().replace(/\s+/g, ' ') : '';
    if (!cleanName || cleanName.length < 2) {
      warnings.push('Skipped an empty or unreadable subject row.');
      continue;
    }
    const key = cleanName.toLowerCase();
    const existing = mergedIncoming.get(key);
    const validDays = (Array.isArray(item.days) ? item.days : [])
      .map((d) => normalizeWeekday(String(d)))
      .filter((d): d is Weekday => d !== null);
    const cleanSlot = typeof item.timeSlot === 'string' ? item.timeSlot.trim() : '';
    const cleanCode = typeof item.code === 'string' ? item.code.trim() : undefined;

    if (existing) {
      deduplicated += 1;
      for (const d of validDays) existing.days.add(d);
      if (cleanSlot) existing.timeSlots.add(cleanSlot);
      if (!existing.code && cleanCode) existing.code = cleanCode;
    } else {
      mergedIncoming.set(key, {
        name: cleanName,
        code: cleanCode,
        days: new Set(validDays),
        timeSlots: new Set(cleanSlot ? [cleanSlot] : []),
      });
    }
  }

  // Step 2: Merge into existing subjects without losing any already-tracked attendance counts.
  const nextSubjects = previousSnapshot.subjects.map((s) => ({ ...s, days: [...s.days], history: [...s.history] }));
  let added = 0;
  let updated = 0;
  const appliedSubjects: AttendanceSubject[] = [];

  for (const [key, entry] of mergedIncoming.entries()) {
    const orderedDays = ALL_WEEKDAYS.filter((d) => entry.days.has(d));
    const slotText = Array.from(entry.timeSlots).slice(0, 2).join(', ') || undefined;
    const matchIdx = nextSubjects.findIndex((s) => s.name.trim().toLowerCase() === key);

    if (matchIdx >= 0) {
      const mergedDays = ALL_WEEKDAYS.filter(
        (d) => nextSubjects[matchIdx].days.includes(d) || orderedDays.includes(d)
      );
      nextSubjects[matchIdx] = {
        ...nextSubjects[matchIdx],
        code: entry.code || nextSubjects[matchIdx].code,
        days: mergedDays,
        timeSlot: slotText || nextSubjects[matchIdx].timeSlot,
      };
      updated += 1;
      appliedSubjects.push(nextSubjects[matchIdx]);
    } else {
      const created: AttendanceSubject = {
        id: makeSubjectId(entry.name),
        name: entry.name,
        code: entry.code,
        attended: 0,
        total: 0,
        days: orderedDays,
        timeSlot: slotText,
        history: [],
      };
      nextSubjects.push(created);
      added += 1;
      appliedSubjects.push(created);
    }
  }

  const nextTarget =
    typeof targetPercent === 'number' && targetPercent >= 50 && targetPercent <= 95
      ? Math.round(targetPercent)
      : previousSnapshot.targetPercent;

  writeAttendanceState({
    targetPercent: nextTarget,
    subjects: nextSubjects,
  });

  return {
    added,
    updated,
    deduplicated,
    warnings,
    previousSnapshot,
    appliedSubjects,
  };
}

export function useAttendanceTracker() {
  const [state, setState] = useState<AttendanceTrackerState>(() => readAttendanceState());

  useEffect(() => {
    const refresh = () => setState(readAttendanceState());
    window.addEventListener(SYNC_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(SYNC_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const updateState = useCallback((updater: (prev: AttendanceTrackerState) => AttendanceTrackerState) => {
    const current = readAttendanceState();
    const next = updater(current);
    writeAttendanceState(next);
    setState(next);
  }, []);

  const addSubject = useCallback(
    (input: { name: string; attended?: number; total?: number; days?: Weekday[]; timeSlot?: string }) => {
      const cleanName = input.name.trim();
      if (!cleanName) return;
      const safeTotal = Math.max(0, Math.floor(input.total ?? 0));
      const safeAttended = Math.min(safeTotal, Math.max(0, Math.floor(input.attended ?? 0)));
      updateState((prev) => ({
        ...prev,
        subjects: [
          ...prev.subjects,
          {
            id: makeSubjectId(cleanName),
            name: cleanName,
            attended: safeAttended,
            total: safeTotal,
            days: input.days ?? [],
            timeSlot: input.timeSlot?.trim() || undefined,
            history: [],
          },
        ],
      }));
    },
    [updateState]
  );

  const markClass = useCallback(
    (subjectId: string, status: 'present' | 'absent') => {
      const today = getLocalDateStr();
      updateState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((s) =>
          s.id !== subjectId
            ? s
            : {
                ...s,
                attended: s.attended + (status === 'present' ? 1 : 0),
                total: s.total + 1,
                history: [...s.history.slice(-59), { date: today, status, timestamp: Date.now() }],
              }
        ),
      }));
    },
    [updateState]
  );

  const undoLastMark = useCallback(
    (subjectId: string) => {
      updateState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((s) => {
          if (s.id !== subjectId || s.history.length === 0) return s;
          const last = s.history[s.history.length - 1];
          return {
            ...s,
            attended: Math.max(0, s.attended - (last.status === 'present' ? 1 : 0)),
            total: Math.max(0, s.total - 1),
            history: s.history.slice(0, -1),
          };
        }),
      }));
    },
    [updateState]
  );

  const updateSubject = useCallback(
    (
      subjectId: string,
      updates: { name?: string; attended?: number; total?: number; days?: Weekday[]; timeSlot?: string }
    ) => {
      updateState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((s) => {
          if (s.id !== subjectId) return s;
          const nextName = typeof updates.name === 'string' && updates.name.trim() ? updates.name.trim() : s.name;
          const nextTotal =
            typeof updates.total === 'number' && Number.isFinite(updates.total)
              ? Math.max(0, Math.floor(updates.total))
              : s.total;
          const rawAttended =
            typeof updates.attended === 'number' && Number.isFinite(updates.attended)
              ? Math.max(0, Math.floor(updates.attended))
              : s.attended;
          const nextAttended = Math.min(nextTotal, rawAttended);
          return {
            ...s,
            name: nextName,
            attended: nextAttended,
            total: nextTotal,
            days: updates.days ?? s.days,
            timeSlot: updates.timeSlot !== undefined ? updates.timeSlot.trim() || undefined : s.timeSlot,
          };
        }),
      }));
    },
    [updateState]
  );

  const deleteSubject = useCallback(
    (subjectId: string) => {
      updateState((prev) => ({
        ...prev,
        subjects: prev.subjects.filter((s) => s.id !== subjectId),
      }));
    },
    [updateState]
  );

  const setTargetPercent = useCallback(
    (target: number) => {
      const clamped = Math.min(95, Math.max(50, Math.round(target)));
      updateState((prev) => ({ ...prev, targetPercent: clamped }));
    },
    [updateState]
  );

  return {
    state,
    addSubject,
    markClass,
    undoLastMark,
    updateSubject,
    deleteSubject,
    setTargetPercent,
  };
}

/**
 * Parses the start time of a period slot string into minutes since midnight.
 * Supports "9:30 AM", "09:30 AM - 10:30 AM", "2:15 pm", "14:00", etc.
 */
export function parseTimeSlotStartMinutes(timeSlot?: string): number | null {
  if (!timeSlot || typeof timeSlot !== 'string') return null;
  const match = timeSlot.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return null;
  let hours = Number.parseInt(match[1], 10);
  const minutes = match[2] ? Number.parseInt(match[2], 10) : 0;
  const meridiem = match[3]?.toLowerCase();
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'pm' && hours !== 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
  } else if (hours < 0 || hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
}

/**
 * Direct non-hook helper used by Service Worker quick-mark notifications
 * (`✓ Present` / `✗ Absent` tapped straight from the Android/desktop tray).
 */
export function markSubjectById(subjectId: string, status: 'present' | 'absent'): AttendanceSubject | null {
  if (!subjectId) return null;
  const current = readAttendanceState();
  const today = getLocalDateStr();
  let updatedSubject: AttendanceSubject | null = null;
  const nextSubjects = current.subjects.map((s) => {
    if (s.id !== subjectId) return s;
    updatedSubject = {
      ...s,
      attended: s.attended + (status === 'present' ? 1 : 0),
      total: s.total + 1,
      history: [...s.history.slice(-59), { date: today, status, timestamp: Date.now() }],
    };
    return updatedSubject;
  });
  if (!updatedSubject) return null;
  writeAttendanceState({ ...current, subjects: nextSubjects });
  return updatedSubject;
}
