import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Check, Plus, Sparkles, X } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';
import {
  getAttendancePercent,
  getClassesCanSkip,
  getClassesMustAttend,
  getOverallAttendance,
  getTodayWeekday,
  useAttendanceTracker,
} from '@/features/academic/logic/attendanceTrackerStore';

/**
 * Compact Everyday College Attendance card directly on the Home screen.
 * Lets students mark today's classes Present/Absent in 1 tap and see instant
 * percentage + skip/attend margins without opening another page.
 */
export function HomeAttendanceCard() {
  const { state, markClass } = useAttendanceTracker();
  const { showToast } = useToast();

  function handleQuickMark(subject: (typeof state.subjects)[number], status: 'present' | 'absent') {
    markClass(subject.id, status);
    const nextAttended = subject.attended + (status === 'present' ? 1 : 0);
    const nextTotal = subject.total + 1;
    const nextPct = getAttendancePercent(nextAttended, nextTotal).toFixed(1);
    showToast(`${subject.name} marked ${status === 'present' ? 'Present' : 'Absent'} (${nextPct}%)`);
  }
  const todayWeekday = getTodayWeekday();

  const overall = useMemo(
    () => getOverallAttendance(state.subjects, state.targetPercent),
    [state.subjects, state.targetPercent]
  );

  const { quickSubjects, totalInPool } = useMemo(() => {
    if (state.subjects.length === 0) return { quickSubjects: [], totalInPool: 0 };
    const todayMatches = todayWeekday
      ? state.subjects.filter((s) => s.days.length === 0 || s.days.includes(todayWeekday))
      : state.subjects;
    const pool = todayMatches.length > 0 ? todayMatches : state.subjects;
    return { quickSubjects: pool.slice(0, 4), totalInPool: pool.length };
  }, [state.subjects, todayWeekday]);

  return (
    <section className="mt-4">
      <div className="glass-card-premium rounded-[18px] p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border border-emerald-400/25 text-emerald-500 dark:text-emerald-400">
              <CalendarCheck size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-sans text-[14px] font-semibold text-navy-900 dark:text-[#f5f6fa] truncate">
                  Daily Attendance
                </h3>
                {overall.total > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      overall.percent >= state.targetPercent
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {overall.percent.toFixed(1)}%
                  </span>
                )}
              </div>
              <p className="text-[11px] text-navy-500 dark:text-[#9298a8] truncate">
                {state.subjects.length === 0
                  ? 'Track daily classes & skip/attend margins'
                  : todayWeekday
                    ? `${todayWeekday} classes · Target ${state.targetPercent}%`
                    : `Target ${state.targetPercent}%`}
              </p>
            </div>
          </div>

          <Link
            to="/academic-tools/attendance-calculator"
            className="shrink-0 text-xs font-semibold text-[#0878ed] hover:underline dark:text-[#3ba0ff]"
          >
            {state.subjects.length > 0 ? 'Manage →' : 'Open →'}
          </Link>
        </div>

        {state.subjects.length === 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              to="/academic-tools/attendance-calculator"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0878ed] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0769d1]"
            >
              <Plus size={13} />
              Add Subjects
            </Link>
            <Link
              to="/ai-assistant"
              state={{
                draftPrompt:
                  'I am uploading my college timetable image. Please extract all my subjects, days (Mon–Sat), and class times, double-check everything carefully, and automatically save them into my Attendance Tracker.',
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#168cff]/35 bg-[#168cff]/10 px-3 py-1.5 text-xs font-semibold text-[#0878ed] hover:bg-[#168cff]/15 dark:text-[#57b2ff]"
            >
              <Sparkles size={13} />
              Scan Timetable Photo
            </Link>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {quickSubjects.map((s) => {
              const pct = getAttendancePercent(s.attended, s.total);
              const isSafe = s.total === 0 || pct >= state.targetPercent;
              const canSkip = getClassesCanSkip(s.attended, s.total, state.targetPercent);
              const mustAttend = getClassesMustAttend(s.attended, s.total, state.targetPercent);

              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-navy-200/70 bg-white/60 px-2.5 py-2 dark:border-white/8 dark:bg-white/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-navy-900 dark:text-white">
                        {s.name}
                      </span>
                      <span
                        className={`shrink-0 text-[11px] font-bold ${
                          s.total === 0
                            ? 'text-navy-400'
                            : isSafe
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {s.total > 0 ? `${pct.toFixed(0)}%` : '0/0'}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-navy-500 dark:text-[#9298a8] truncate">
                      {s.total === 0
                        ? 'Tap ✓ or ✗ to start'
                        : isSafe
                          ? canSkip > 0
                            ? `${s.attended}/${s.total} · Can skip ${canSkip}`
                            : `${s.attended}/${s.total} · Don't skip next`
                          : `${s.attended}/${s.total} · Attend next ${mustAttend}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickMark(s, 'present')}
                      aria-label={`Mark ${s.name} present`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 active:scale-95 dark:text-emerald-300"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickMark(s, 'absent')}
                      aria-label={`Mark ${s.name} absent`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 active:scale-95 dark:text-rose-300"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
            {totalInPool > quickSubjects.length && (
              <Link
                to="/academic-tools/attendance-calculator"
                className="block pt-1 text-center text-[11px] font-semibold text-[#0878ed] hover:underline dark:text-[#3ba0ff]"
              >
                + {totalInPool - quickSubjects.length} more {totalInPool - quickSubjects.length === 1 ? 'class' : 'classes'} today →
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
