import {
  importTimetableSubjects,
  writeAttendanceState,
  type AttendanceSubject,
  type AttendanceTrackerState,
  type TimetableImportSubjectInput,
} from '@/features/academic/logic/attendanceTrackerStore';
import { localStorageService } from '@/services/localStorageService';
import type { CountdownExam } from '@/features/productivity/logic/examCountdownTypes';

export interface TimetableAttendanceAction {
  type: 'setup_timetable_attendance';
  targetPercent?: number;
  subjects: TimetableImportSubjectInput[];
}

export interface AddExamsAction {
  type: 'add_exam_countdowns';
  exams: Array<{ name: string; date: string; subject?: string }>;
}

export type LocalAgentAction = TimetableAttendanceAction | AddExamsAction;

export interface ExecutedAgentResult {
  actionType: LocalAgentAction['type'];
  headline: string;
  details: string[];
  warnings: string[];
  appliedSubjects?: AttendanceSubject[];
  linkTo: string;
  linkLabel: string;
  undo: () => void;
}

const ACTION_BLOCK_REGEX = /```allrounder-action\s*([\s\S]*?)```/gi;
const APPLIED_IDS_KEY = 'ar-applied-agent-msg-ids-v1';

export function stripAgentActionBlocks(markdown: string): string {
  return markdown.replace(ACTION_BLOCK_REGEX, '').trim();
}

export function extractAgentActions(markdown: string): LocalAgentAction[] {
  const actions: LocalAgentAction[] = [];
  ACTION_BLOCK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ACTION_BLOCK_REGEX.exec(markdown)) !== null) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      const sanitized = raw.replace(/,\s*([}\]])/g, '$1');
      const parsed = JSON.parse(sanitized) as Partial<LocalAgentAction>;
      if (parsed?.type === 'setup_timetable_attendance' && Array.isArray(parsed.subjects)) {
        actions.push({
          type: 'setup_timetable_attendance',
          targetPercent: typeof parsed.targetPercent === 'number' ? parsed.targetPercent : undefined,
          subjects: parsed.subjects,
        });
      } else if (parsed?.type === 'add_exam_countdowns' && Array.isArray(parsed.exams)) {
        actions.push({
          type: 'add_exam_countdowns',
          exams: parsed.exams,
        });
      }
    } catch {
      // Ignore incomplete/malformed JSON while streaming.
    }
  }
  return actions;
}

function getAppliedMessageIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(APPLIED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markMessageAgentApplied(messageId: string): void {
  if (typeof window === 'undefined') return;
  const set = getAppliedMessageIds();
  set.add(messageId);
  try {
    window.sessionStorage.setItem(APPLIED_IDS_KEY, JSON.stringify(Array.from(set).slice(-60)));
  } catch {
    // ignore
  }
}

export function isMessageAgentApplied(messageId: string): boolean {
  return getAppliedMessageIds().has(messageId);
}

export function executeLocalAgentAction(action: LocalAgentAction): ExecutedAgentResult | null {
  if (action.type === 'setup_timetable_attendance') {
    const res = importTimetableSubjects(action.subjects, action.targetPercent);
    if (res.added === 0 && res.updated === 0) return null;

    const prevSnapshot: AttendanceTrackerState = res.previousSnapshot;
    const parts: string[] = [];
    if (res.added > 0) parts.push(`${res.added} new ${res.added === 1 ? 'subject' : 'subjects'} added`);
    if (res.updated > 0) parts.push(`${res.updated} existing updated`);
    if (res.deduplicated > 0) parts.push(`${res.deduplicated} duplicate rows merged`);

    return {
      actionType: 'setup_timetable_attendance',
      headline: `Double-checked & saved to Attendance Tracker`,
      details: parts,
      warnings: res.warnings,
      appliedSubjects: res.appliedSubjects,
      linkTo: '/academic-tools/attendance-calculator',
      linkLabel: 'Open Attendance Tracker',
      undo: () => {
        writeAttendanceState(prevSnapshot);
      },
    };
  }

  if (action.type === 'add_exam_countdowns') {
    const prevExams = localStorageService.get<CountdownExam[]>('ar-exam-countdowns', []);
    const existingKeys = new Set(prevExams.map((e) => `${e.name.trim().toLowerCase()}|${e.date}`));
    const addedExams: CountdownExam[] = [];
    const warnings: string[] = [];

    for (const item of action.exams) {
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      const date = typeof item.date === 'string' ? item.date.trim() : '';
      if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        warnings.push(`Skipped invalid exam entry (${name || 'unnamed'}).`);
        continue;
      }
      const key = `${name.toLowerCase()}|${date}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      addedExams.push({
        id: `exam-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        subject: item.subject?.trim() || name,
        date,
        priority: 'high',
      });
    }

    if (addedExams.length === 0) return null;
    localStorageService.set('ar-exam-countdowns', [...prevExams, ...addedExams]);

    return {
      actionType: 'add_exam_countdowns',
      headline: `Double-checked & saved ${addedExams.length} exam ${addedExams.length === 1 ? 'date' : 'dates'}`,
      details: addedExams.map((e) => `${e.name} (${e.date})`),
      warnings,
      linkTo: '/productivity/exam-countdown',
      linkLabel: 'Open Exam Countdown',
      undo: () => {
        localStorageService.set('ar-exam-countdowns', prevExams);
      },
    };
  }

  return null;
}
