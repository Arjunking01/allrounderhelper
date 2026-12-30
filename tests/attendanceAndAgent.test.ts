import { beforeEach, describe, expect, it } from 'vitest';
import {
  getAttendancePercent,
  getClassesCanSkip,
  getClassesMustAttend,
  getOverallAttendance,
  importTimetableSubjects,
  markSubjectById,
  parseTimeSlotStartMinutes,
  readAttendanceState,
  writeAttendanceState,
} from '@/features/academic/logic/attendanceTrackerStore';
import {
  executeLocalAgentAction,
  extractAgentActions,
  stripAgentActionBlocks,
} from '@/features/ai/logic/localAgentActions';

describe('College Attendance Tracker math & timetable import', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('computes exact attendance percentage, safe skip count, and recovery classes', () => {
    expect(getAttendancePercent(0, 0)).toBe(0);
    expect(getAttendancePercent(24, 30)).toBeCloseTo(80, 5);
    expect(getClassesCanSkip(24, 30, 75)).toBe(2); // 24 / 32 = 75%
    expect(getClassesMustAttend(24, 30, 75)).toBe(0);

    // Below target: 18 / 28 = 64.29% -> need 12 consecutive classes -> 30 / 40 = 75%
    expect(getClassesCanSkip(18, 28, 75)).toBe(0);
    expect(getClassesMustAttend(18, 28, 75)).toBe(12);

    // Exact boundary: 3 / 4 = 75% -> can skip 0, must attend 0
    expect(getClassesCanSkip(3, 4, 75)).toBe(0);
    expect(getClassesMustAttend(3, 4, 75)).toBe(0);
  });

  it('deduplicates subjects, normalizes weekdays, and preserves existing counts on re-import', () => {
    writeAttendanceState({
      targetPercent: 75,
      subjects: [
        {
          id: 'subj-existing',
          name: 'Physics',
          attended: 15,
          total: 20,
          days: ['Mon'],
          history: [],
        },
      ],
    });

    const result = importTimetableSubjects(
      [
        { name: 'Physics', days: ['Wednesday', 'fri'], timeSlot: '9:30 AM' },
        { name: 'Data Structures', days: ['Mon', 'Tue'], timeSlot: '10:30 AM' },
        { name: 'data structures', days: ['Thu'], timeSlot: '2:00 PM' },
        { name: ' ', days: ['Mon'] }, // garbage row skipped
      ],
      80
    );

    expect(result.added).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.deduplicated).toBe(1);
    expect(result.warnings.length).toBe(1);

    const saved = readAttendanceState();
    expect(saved.targetPercent).toBe(80);
    expect(saved.subjects).toHaveLength(2);

    const physics = saved.subjects.find((s) => s.name === 'Physics')!;
    expect(physics.attended).toBe(15);
    expect(physics.total).toBe(20);
    expect(physics.days).toEqual(['Mon', 'Wed', 'Fri']);

    const ds = saved.subjects.find((s) => s.name === 'Data Structures')!;
    expect(ds.days).toEqual(['Mon', 'Tue', 'Thu']);

    const overall = getOverallAttendance(saved.subjects, 75);
    expect(overall.attended).toBe(15);
    expect(overall.total).toBe(20);
    expect(overall.percent).toBeCloseTo(75, 5);
  });

  it('parses period time slots accurately and supports direct quick-mark by subject ID', () => {
    expect(parseTimeSlotStartMinutes('9:30 AM')).toBe(570);
    expect(parseTimeSlotStartMinutes('09:30 AM – 10:30 AM')).toBe(570);
    expect(parseTimeSlotStartMinutes('2:15 pm')).toBe(855);
    expect(parseTimeSlotStartMinutes('14:00')).toBe(840);
    expect(parseTimeSlotStartMinutes('12:00 PM')).toBe(720);
    expect(parseTimeSlotStartMinutes('12:30 AM')).toBe(30);
    expect(parseTimeSlotStartMinutes('invalid')).toBeNull();

    writeAttendanceState({
      targetPercent: 75,
      subjects: [
        { id: 'subj-chem', name: 'Chemistry', attended: 4, total: 5, days: ['Mon'], timeSlot: '9:30 AM', history: [] },
      ],
    });

    const updated = markSubjectById('subj-chem', 'absent');
    expect(updated?.attended).toBe(4);
    expect(updated?.total).toBe(6);
    expect(readAttendanceState().subjects[0].history).toHaveLength(1);
    expect(readAttendanceState().subjects[0].history[0].status).toBe('absent');
  });
});

describe('AI Local Agent action parsing, trailing-comma recovery, and Undo', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('extracts action blocks with trailing commas, strips JSON from visible prose, and supports Undo', () => {
    const aiReply = [
      'I scanned and double-checked your timetable!',
      '',
      '```allrounder-action',
      '{',
      '  "type": "setup_timetable_attendance",',
      '  "targetPercent": 75,',
      '  "subjects": [',
      '    { "name": "Maths II", "days": ["Mon", "Wed", "Fri"], "timeSlot": "9:00 AM", },',
      '  ],',
      '}',
      '```',
    ].join('\n');

    expect(stripAgentActionBlocks(aiReply)).toBe('I scanned and double-checked your timetable!');

    const actions = extractAgentActions(aiReply);
    expect(actions).toHaveLength(1);
    expect(actions[0].type).toBe('setup_timetable_attendance');

    const executed = executeLocalAgentAction(actions[0]);
    expect(executed).not.toBeNull();
    expect(readAttendanceState().subjects).toHaveLength(1);
    expect(readAttendanceState().subjects[0].name).toBe('Maths II');

    // 1-tap Undo restores clean empty state
    executed!.undo();
    expect(readAttendanceState().subjects).toHaveLength(0);
  });
});
