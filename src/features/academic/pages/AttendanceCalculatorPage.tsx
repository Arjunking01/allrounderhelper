import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CalendarCheck,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CalculatorLayout } from '@/components/CalculatorLayout';
import { FlameCharacter } from '@/components/FlameCharacter';
import { ViralShareButton } from '@/components/ViralShareButton';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/Field';
import { ResultStat } from '@/components/ui/ResultStat';
import { useToast } from '@/components/ToastProvider';
import { getNotificationPermission, requestNotificationPermission, sendPeriodAttendanceNotification } from '@/services/notificationService';
import { calculateAttendance } from '../logic/calculations';
import {
  ALL_WEEKDAYS,
  getAttendancePercent,
  getClassesCanSkip,
  getClassesMustAttend,
  getLocalDateStr,
  getOverallAttendance,
  getTodayWeekday,
  useAttendanceTracker,
  type Weekday,
} from '../logic/attendanceTrackerStore';
import { getToolBySlug } from '@/data/toolsRegistry';

const tool = getToolBySlug('attendance-calculator')!;

export default function AttendanceCalculatorPage() {
  const { showToast } = useToast();
  const { state, addSubject, updateSubject, markClass, undoLastMark, deleteSubject, setTargetPercent } =
    useAttendanceTracker();

  const [tab, setTab] = useState<'tracker' | 'calculator'>('tracker');
  const [filterDay, setFilterDay] = useState<'today' | 'all'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAttended, setEditAttended] = useState('');
  const [editTotal, setEditTotal] = useState('');
  const [editTimeSlot, setEditTimeSlot] = useState('');
  const [editDays, setEditDays] = useState<Weekday[]>([]);

  // Add Subject Form
  const [newName, setNewName] = useState('');
  const [newAttended, setNewAttended] = useState('');
  const [newTotal, setNewTotal] = useState('');
  const [newTimeSlot, setNewTimeSlot] = useState('');
  const [newDays, setNewDays] = useState<Weekday[]>(['Mon', 'Wed', 'Fri']);

  // Quick Calculator State
  const [attended, setAttended] = useState('');
  const [total, setTotal] = useState('');
  const [target, setTarget] = useState(String(state.targetPercent));

  const todayWeekday = getTodayWeekday();
  const todayDate = getLocalDateStr();

  const overall = useMemo(
    () => getOverallAttendance(state.subjects, state.targetPercent),
    [state.subjects, state.targetPercent]
  );

  const visibleSubjects = useMemo(() => {
    if (filterDay === 'all' || !todayWeekday) return state.subjects;
    const matched = state.subjects.filter(
      (s) => s.days.length === 0 || s.days.includes(todayWeekday)
    );
    return matched;
  }, [state.subjects, filterDay, todayWeekday]);

  const validCalc =
    attended !== '' &&
    total !== '' &&
    parseFloat(total) > 0 &&
    parseFloat(attended) >= 0 &&
    parseFloat(attended) <= parseFloat(total);

  const calcResult = useMemo(
    () =>
      validCalc
        ? calculateAttendance(parseFloat(attended), parseFloat(total), parseFloat(target))
        : null,
    [attended, total, target, validCalc]
  );

  function toggleDay(day: Weekday) {
    setNewDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : ALL_WEEKDAYS.filter((d) => prev.includes(d) || d === day)
    );
  }

  function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) {
      showToast('Enter a subject name first.', 'error');
      return;
    }
    const t = newTotal ? Math.max(0, parseInt(newTotal, 10) || 0) : 0;
    const a = newAttended ? Math.min(t, Math.max(0, parseInt(newAttended, 10) || 0)) : 0;
    addSubject({
      name: newName.trim(),
      attended: a,
      total: t,
      days: newDays,
      timeSlot: newTimeSlot.trim() || undefined,
    });
    setNewName('');
    setNewAttended('');
    setNewTotal('');
    setNewTimeSlot('');
    setShowAddForm(false);
    showToast('Subject added to Attendance Tracker');
  }

  function startEditSubject(subject: (typeof state.subjects)[number]) {
    setEditingId(subject.id);
    setEditName(subject.name);
    setEditAttended(String(subject.attended));
    setEditTotal(String(subject.total));
    setEditTimeSlot(subject.timeSlot ?? '');
    setEditDays(subject.days);
  }

  function toggleEditDay(day: Weekday) {
    setEditDays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : ALL_WEEKDAYS.filter((d) => prev.includes(d) || d === day)
    );
  }

  function saveEditSubject(subjectId: string) {
    const nextTotal = Math.max(0, parseInt(editTotal, 10) || 0);
    const nextAttended = Math.min(nextTotal, Math.max(0, parseInt(editAttended, 10) || 0));
    updateSubject(subjectId, {
      name: editName.trim() || undefined,
      attended: nextAttended,
      total: nextTotal,
      timeSlot: editTimeSlot,
      days: editDays,
    });
    setEditingId(null);
    showToast('Updated subject counts');
  }

  const flameMood =
    overall.total === 0
      ? 'study'
      : overall.percent >= state.targetPercent
        ? 'cool'
        : 'streak-risk';

  return (
    <CalculatorLayout
      toolName="Attendance Tracker & Calculator"
      tagline="Mark daily classes in 1 tap, track subject percentages, and see exact skip or attend margins."
      description={tool.description}
      path="/academic-tools/attendance-calculator"
      icon={CalendarCheck}
      breadcrumb={{ label: 'Attendance Tracker' }}
      article={article}
      resultSummary={
        overall.total > 0
          ? `Overall Attendance: ${overall.percent.toFixed(1)}% (${overall.attended}/${overall.total}) · Target ${state.targetPercent}%`
          : calcResult
            ? `Attendance: ${calcResult.currentPercent.toFixed(2)}% · Can miss ${calcResult.canMiss} · Need to attend ${calcResult.needToAttend}`
            : ''
      }
    >
      {/* Top Mode Switcher */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-navy-200/80 bg-white/80 p-1 dark:border-white/12 dark:bg-white/6">
          <button
            type="button"
            onClick={() => setTab('tracker')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'tracker'
                ? 'bg-[#0878ed] text-white shadow-sm'
                : 'text-navy-600 dark:text-[#b7bfd3]'
            }`}
          >
            Daily Tracker ({state.subjects.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('calculator')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'calculator'
                ? 'bg-[#0878ed] text-white shadow-sm'
                : 'text-navy-600 dark:text-[#b7bfd3]'
            }`}
          >
            Quick Calculator
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              let perm = getNotificationPermission();
              if (perm === 'default') {
                perm = await requestNotificationPermission();
              }
              if (perm !== 'granted') {
                showToast('Enable notifications in browser settings to get Present/Absent period alerts.', 'error');
                return;
              }
              const sample = state.subjects[0];
              const ok = await sendPeriodAttendanceNotification({
                subjectId: sample?.id ?? '',
                subjectName: sample?.name ?? 'Sample Period',
                timeSlot: sample?.timeSlot ?? 'Now',
              });
              showToast(
                ok
                  ? 'Period alert sent! Pull down your notification bar to tap Present or Absent.'
                  : 'Could not display notification on this browser.',
                ok ? 'success' : 'error'
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
          >
            <Bell size={13} />
            Period Alerts
          </button>
          <Link
            to="/ai-assistant"
            state={{
              draftPrompt:
                'I am uploading my college timetable image. Please extract all my subjects, days (Mon–Sat), and class times, double-check everything carefully, and automatically save them into my Attendance Tracker.',
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#168cff]/35 bg-[#168cff]/10 px-3 py-1.5 text-xs font-semibold text-[#0878ed] hover:bg-[#168cff]/15 dark:text-[#57b2ff]"
          >
            <Sparkles size={13} />
            Scan Timetable Photo with AI
          </Link>
        </div>
      </div>

      {tab === 'tracker' ? (
        <div className="space-y-4">
          {/* Overall Attendance Summary Hero */}
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-navy-500 dark:text-[#9298a8]">
                    Overall Attendance
                  </span>
                  <div className="inline-flex items-center gap-1 rounded-full border border-navy-200/80 px-2 py-0.5 text-[11px] dark:border-white/12">
                    <span className="text-navy-500 dark:text-[#9298a8]">Target:</span>
                    {[75, 80, 85].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setTargetPercent(pct)}
                        className={`rounded-full px-1.5 py-0.5 font-semibold ${
                          state.targetPercent === pct
                            ? 'bg-[#0878ed] text-white'
                            : 'text-navy-600 dark:text-[#b7bfd3]'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-2 flex items-baseline gap-2.5">
                  <span
                    className={`font-display text-3xl sm:text-4xl font-bold ${
                      overall.total === 0
                        ? 'text-navy-900 dark:text-white'
                        : overall.percent >= state.targetPercent
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {overall.total > 0 ? `${overall.percent.toFixed(1)}%` : '—'}
                  </span>
                  <span className="text-xs text-navy-500 dark:text-[#9298a8]">
                    {overall.attended} / {overall.total} classes attended
                  </span>
                </div>

                <p className="mt-1.5 text-xs text-navy-600 dark:text-[#b7bfd3]">
                  {overall.total === 0
                    ? 'Add your subjects below or upload your timetable photo to AI Assistant to set up automatically.'
                    : overall.percent >= state.targetPercent
                      ? `Safe zone! You can skip up to ${overall.canSkip} upcoming ${overall.canSkip === 1 ? 'class' : 'classes'} overall and stay ≥ ${state.targetPercent}%.`
                      : `Attend the next ${overall.mustAttend} consecutive ${overall.mustAttend === 1 ? 'class' : 'classes'} to reach ${state.targetPercent}%.`}
                </p>
                {overall.total > 0 && (
                  <div className="mt-2.5">
                    <ViralShareButton
                      title="My 75% Attendance Status — ALLROUNDER HELPER"
                      label="Share Status on WhatsApp"
                      url="https://allrounderhelper.vercel.app/academic-tools/attendance-calculator"
                      text={
                        overall.percent >= state.targetPercent
                          ? `Safe Zone 😎 My attendance is ${overall.percent.toFixed(1)}% — I can safely skip ${overall.canSkip} upcoming ${overall.canSkip === 1 ? 'class' : 'classes'} and stay above ${state.targetPercent}%! Check yours free (no login):`
                          : `Attendance Alert 😅 Currently at ${overall.percent.toFixed(1)}% — need ${overall.mustAttend} consecutive ${overall.mustAttend === 1 ? 'class' : 'classes'} to hit ${state.targetPercent}%! Check yours free:`
                      }
                    />
                  </div>
                )}
              </div>

              <FlameCharacter
                mood={flameMood}
                alt="Flame attendance coach"
                interactive className="h-24 w-24 sm:h-28 sm:w-28 shrink-0"
              />
            </div>

            {overall.total > 0 && (
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-navy-100 dark:bg-white/10">
                <div
                  className={`h-full rounded-full ${
                    overall.percent >= state.targetPercent ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.round(overall.percent))}%` }}
                />
              </div>
            )}
          </Card>

          {/* Filter & Add Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterDay('all')}
                className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                  filterDay === 'all'
                    ? 'border-[#168cff]/60 bg-[#0878ed] text-white'
                    : 'border-navy-200/80 bg-white/75 text-navy-600 dark:border-white/12 dark:bg-white/6 dark:text-[#b7bfd3]'
                }`}
              >
                All Subjects ({state.subjects.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterDay('today')}
                className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                  filterDay === 'today'
                    ? 'border-[#168cff]/60 bg-[#0878ed] text-white'
                    : 'border-navy-200/80 bg-white/75 text-navy-600 dark:border-white/12 dark:bg-white/6 dark:text-[#b7bfd3]'
                }`}
              >
                {todayWeekday ? `Today (${todayWeekday})` : 'Today'}
              </button>
            </div>

            <Button size="sm" onClick={() => setShowAddForm((v) => !v)}>
              <Plus size={14} />
              Add Subject
            </Button>
          </div>

          {/* Add Subject Drawer */}
          {showAddForm && (
            <Card className="p-4">
              <form onSubmit={handleAddSubject} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-navy-600 dark:text-[#b7bfd3] mb-1">
                      Subject name *
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Data Structures, Physics, Maths-II"
                      className="w-full rounded-xl border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-navy-600 dark:text-[#b7bfd3] mb-1">
                      Time slot (optional)
                    </label>
                    <input
                      type="text"
                      value={newTimeSlot}
                      onChange={(e) => setNewTimeSlot(e.target.value)}
                      placeholder="e.g. 9:30 AM – 10:30 AM"
                      className="w-full rounded-xl border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-navy-600 dark:text-[#b7bfd3] mb-1">
                      Already attended (optional)
                    </label>
                    <input
                      type="number" inputMode="decimal"
                      min="0"
                      value={newAttended}
                      onChange={(e) => setNewAttended(e.target.value)}
                      placeholder="0"
                      className="w-full rounded-xl border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-navy-600 dark:text-[#b7bfd3] mb-1">
                      Total held so far (optional)
                    </label>
                    <input
                      type="number" inputMode="decimal"
                      min="0"
                      value={newTotal}
                      onChange={(e) => setNewTotal(e.target.value)}
                      placeholder="0"
                      className="w-full rounded-xl border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-navy-600 dark:text-[#b7bfd3] mb-1.5">
                    Scheduled days
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_WEEKDAYS.map((day) => {
                      const active = newDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDay(day)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold border ${
                            active
                              ? 'border-[#168cff] bg-[#0878ed] text-white'
                              : 'border-navy-200 bg-white text-navy-600 dark:border-white/15 dark:bg-white/5 dark:text-[#b7bfd3]'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button type="button" variant="secondary" size="sm" onClick={() => setShowAddForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Save Subject
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* Subject Cards */}
          {visibleSubjects.length === 0 ? (
            <Card className="p-6 text-center">
              <p className="text-sm font-semibold text-navy-900 dark:text-white">
                {state.subjects.length === 0
                  ? 'No subjects added yet'
                  : `No classes scheduled for ${todayWeekday ?? 'today'}`}
              </p>
              <p className="mt-1 text-xs text-navy-500 dark:text-[#9298a8]">
                {state.subjects.length === 0
                  ? 'Tap "Add Subject" above, or upload your college timetable photo in AI Assistant and let it set up every subject automatically.'
                  : 'Switch to "All Subjects" to mark any extra or rescheduled class.'}
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleSubjects.map((subject) => {
                const pct = getAttendancePercent(subject.attended, subject.total);
                const canSkip = getClassesCanSkip(subject.attended, subject.total, state.targetPercent);
                const mustAttend = getClassesMustAttend(subject.attended, subject.total, state.targetPercent);
                const isSafe = subject.total === 0 || pct >= state.targetPercent;
                const todayMarks = subject.history.filter((h) => h.date === todayDate);

                return (
                  <Card key={subject.id} className="p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-sans text-sm font-semibold text-navy-900 dark:text-white truncate">
                            {subject.name}
                          </h3>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-navy-500 dark:text-[#9298a8]">
                            {subject.timeSlot && <span>{subject.timeSlot}</span>}
                            {subject.days.length > 0 && (
                              <span>{subject.days.join(' · ')}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-sm font-bold ${
                              subject.total === 0
                                ? 'bg-navy-100 text-navy-600 dark:bg-white/10 dark:text-[#b7bfd3]'
                                : isSafe
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {subject.total > 0 ? `${pct.toFixed(1)}%` : 'New'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              editingId === subject.id ? setEditingId(null) : startEditSubject(subject)
                            }
                            aria-label={`Edit ${subject.name}`}
                            title="Edit counts or name"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-navy-400 hover:bg-[#168cff]/10 hover:text-[#0878ed]"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSubject(subject.id)}
                            aria-label={`Delete ${subject.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-navy-400 hover:bg-rose-500/10 hover:text-rose-500"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span className="text-navy-600 dark:text-[#b7bfd3]">
                          Attended <strong>{subject.attended}</strong> / {subject.total}
                        </span>
                        <span
                          className={`font-medium ${
                            subject.total === 0
                              ? 'text-navy-500 dark:text-[#9298a8]'
                              : isSafe
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {subject.total === 0
                            ? 'Mark your first class'
                            : isSafe
                              ? canSkip > 0
                                ? `Can skip ${canSkip} ${canSkip === 1 ? 'class' : 'classes'}`
                                : 'On edge — don’t skip next'
                              : `Attend next ${mustAttend} ${mustAttend === 1 ? 'class' : 'classes'}`}
                        </span>
                      </div>

                      {todayMarks.length > 0 && (
                        <p className="mt-1 text-[11px] text-navy-400 dark:text-[#8d96ab]">
                          Today: {todayMarks.map((m) => (m.status === 'present' ? '✓ Present' : '✗ Absent')).join(', ')}
                        </p>
                      )}

                      {editingId === subject.id && (
                        <div className="mt-3 space-y-2 rounded-xl border border-[#168cff]/30 bg-[#168cff]/5 p-2.5">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Subject name"
                              className="col-span-2 rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                            />
                            <div>
                              <label className="block text-[10px] text-navy-500 dark:text-[#9298a8] mb-0.5">
                                Attended
                              </label>
                              <input
                                type="number" inputMode="decimal"
                                min="0"
                                value={editAttended}
                                onChange={(e) => setEditAttended(e.target.value)}
                                className="w-full rounded-lg border border-navy-200 bg-white px-2 py-1 text-xs text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-navy-500 dark:text-[#9298a8] mb-0.5">
                                Total held
                              </label>
                              <input
                                type="number" inputMode="decimal"
                                min="0"
                                value={editTotal}
                                onChange={(e) => setEditTotal(e.target.value)}
                                className="w-full rounded-lg border border-navy-200 bg-white px-2 py-1 text-xs text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                              />
                            </div>
                          </div>
                          <input
                            type="text"
                            value={editTimeSlot}
                            onChange={(e) => setEditTimeSlot(e.target.value)}
                            placeholder="Time slot (optional)"
                            className="w-full rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs text-navy-900 dark:border-white/15 dark:bg-navy-900/70 dark:text-white"
                          />
                          <div className="flex flex-wrap gap-1">
                            {ALL_WEEKDAYS.map((day) => {
                              const active = editDays.includes(day);
                              return (
                                <button
                                  key={day}
                                  type="button"
                                  onClick={() => toggleEditDay(day)}
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${
                                    active
                                      ? 'border-[#168cff] bg-[#0878ed] text-white'
                                      : 'border-navy-200 bg-white text-navy-600 dark:border-white/15 dark:bg-white/5 dark:text-[#b7bfd3]'
                                  }`}
                                >
                                  {day}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex justify-end gap-1.5">
                            <Button type="button" variant="secondary" size="sm" onClick={() => setEditingId(null)}>
                              Cancel
                            </Button>
                            <Button type="button" size="sm" onClick={() => saveEditSubject(subject.id)}>
                              Save
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1 border-t border-navy-100 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => markClass(subject.id, 'present')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/25 active:scale-95 dark:text-emerald-300"
                      >
                        <Check size={14} />
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={() => markClass(subject.id, 'absent')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/25 active:scale-95 dark:text-rose-300"
                      >
                        <X size={14} />
                        Absent
                      </button>
                      {subject.history.length > 0 && (
                        <button
                          type="button"
                          onClick={() => undoLastMark(subject.id)}
                          aria-label={`Undo last mark for ${subject.name}`}
                          title="Undo last mark"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-navy-200/80 text-navy-500 hover:text-navy-900 dark:border-white/12 dark:text-[#9298a8] dark:hover:text-white"
                        >
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <Card>
          <div className="grid sm:grid-cols-3 gap-4">
            <NumberField
              id="attended"
              label="Classes attended"
              placeholder="e.g. 42"
              value={attended}
              onChange={(e) => setAttended(e.target.value)}
            />
            <NumberField
              id="total"
              label="Total classes held"
              placeholder="e.g. 50"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
            <NumberField
              id="target"
              label="Target attendance"
              suffix="%"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </div>
          {attended !== '' && total !== '' && !validCalc && (
            <p className="mt-3 text-sm text-red-500" role="alert">
              {parseFloat(total) <= 0
                ? 'Total classes held must be greater than 0.'
                : 'Classes attended can\u2019t exceed total classes held — double-check the two numbers.'}
            </p>
          )}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-navy-100 dark:border-white/10 pt-6">
            <ResultStat
              label="Current attendance"
              value={calcResult ? `${calcResult.currentPercent.toFixed(2)}%` : '—'}
            />
            <ResultStat
              label="Classes you can miss"
              value={calcResult ? String(calcResult.canMiss) : '—'}
              tone="emerald"
            />
            <ResultStat
              label="Classes you must attend"
              value={calcResult ? String(calcResult.needToAttend) : '—'}
              tone="violet"
            />
          </div>
        </Card>
      )}
    </CalculatorLayout>
  );
}

const article = {
  intro:
    'Track every college subject day by day with 1-tap Present/Absent marking, see your live attendance percentage instantly, and know the exact number of classes you can safely skip or must attend.',
  whyItMatters:
    'Most colleges enforce a 75% (or 80%) minimum attendance rule for Mid and Semester exams. Marking classes daily takes two seconds and prevents surprise shortages before hall tickets are issued.',
  howItWorks: [
    'Add your subjects manually or upload your college timetable photo in AI Assistant to import them automatically.',
    'Tap Present or Absent after each class to update your live subject and overall attendance.',
    'Check the instant margin pill on every card to see how many classes you can skip or must attend next.',
  ],
  examples: [
    {
      title: 'Safe margin',
      body: 'Attended 24 of 30 classes (80%) with a 75% target — you can skip 2 upcoming classes and still stay at 75%.',
    },
    {
      title: 'Recovery plan',
      body: 'Attended 18 of 28 classes (64.3%) with a 75% target — attend the next 12 consecutive classes to cross 75%.',
    },
  ],
  mistakes: [
    'Forgetting to log labs or extra classes that count toward your college portal total.',
    'Assuming 75% applies when your department enforces 80% or separate lab attendance.',
  ],
  tips: [
    'Use the Today’s Attendance card directly on the Home screen to mark classes in 2 seconds.',
    'Upload a photo of your semester timetable to AI Assistant to auto-create all subjects and class days.',
  ],
  faqs: [
    {
      question: 'Where is my attendance data stored?',
      answer: 'All subjects and daily logs stay privately on your device in localStorage — no account or internet required.',
    },
    {
      question: 'Can AI import my timetable photo?',
      answer:
        'Yes. Tap "Scan Timetable Photo with AI", attach a photo of your class timetable, and the AI agent will extract, double-check, and save every subject and weekday into your Attendance Tracker.',
    },
  ],
  related: [
    { label: 'CGPA Calculator', href: '/academic-tools/cgpa-calculator' },
    { label: 'Exam Countdown', href: '/productivity/exam-countdown' },
    { label: 'PDF Reader', href: '/document-tools/pdf-reader' },
  ],
};
