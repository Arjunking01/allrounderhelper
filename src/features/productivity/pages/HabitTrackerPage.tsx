import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Plus, Trash2 } from 'lucide-react';
import { ProductivityToolLayout } from '@/components/ProductivityToolLayout';
import { FlameCharacter, type FlameMood } from '@/components/FlameCharacter';
import { ViralShareButton } from '@/components/ViralShareButton';
import { FlameStreakCelebration, type StreakCelebrationData } from '@/components/FlameStreakCelebration';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { clsx } from '@/lib/utils/clsx';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { getProductivityToolBySlug } from '@/data/productivityRegistry';
import { HABIT_COLORS, currentStreak, bestStreak, completionRate, missedYesterday, dateKey, type Habit } from '../logic/habitTypes';
import type { ToolArticleContent } from '@/components/ToolArticle';

const tool = getProductivityToolBySlug('habit-tracker')!;

const article: ToolArticleContent = {
  intro:
    'The Habit Tracker lets you check off daily habits, see a 35-day history at a glance, and track your current and best streaks for each one. It\u2019s built for habits you want to repeat consistently — like reading, exercise, or a daily study block — rather than one-off tasks.',
  whyItMatters:
    'Streak-based tracking works because it makes consistency visible. A single missed day feels different when you can see a 20-day streak next to it versus when there\u2019s no record at all — that visibility is often what keeps a habit going past the first couple of weeks.',
  howItWorks: [
    'Add a habit with a name and color.',
    'Each day, tap the habit to mark it complete for that day.',
    'The 35-day grid shows your recent history at a glance, color-coded by habit.',
    'Current streak counts consecutive completed days up to today; best streak is your longest run ever for that habit.',
    'A completion rate is calculated from your full history, so occasional gaps don\u2019t erase past progress.',
  ],
  examples: [
    {
      title: 'Daily study habit',
      body: 'Track "30 minutes of revision" every day during exam season to build a consistent study routine rather than cramming.',
    },
    {
      title: 'Physical habits',
      body: 'Track something simple like "10-minute walk" or "stretch" — habits are easier to sustain when the bar to check them off is low.',
    },
  ],
  mistakes: [
    'Adding too many habits at once — three or four consistently tracked habits beat ten that get abandoned within a week.',
    'Treating a broken streak as a reason to quit entirely — the best streak is saved separately, so one missed day doesn\u2019t erase your progress.',
    'Choosing habits that are too vague to check off honestly, like "be productive" instead of a specific, repeatable action.',
  ],
  tips: [
    'Pick habits you can realistically do every day, even a smaller version of them, rather than an ideal version you\u2019ll skip when busy.',
    'Use distinct colors per habit so the 35-day grid stays easy to read once you\u2019re tracking several.',
    'Check the "missed yesterday" signal early in the day — catching a gap quickly makes it easier to get back on track.',
  ],
  faqs: [
    {
      question: 'What happens if I miss a day?',
      answer: 'Your current streak resets, but your best streak and full completion history stay saved — missing a day doesn\u2019t erase past progress.',
    },
    {
      question: 'Can I track a habit that isn\u2019t daily, like twice a week?',
      answer: 'The tracker is built around daily check-ins; for a habit with a specific weekly schedule, the Weekly Planner may fit better.',
    },
    {
      question: 'Is my habit data private?',
      answer: 'Yes — it\u2019s stored only in your browser\u2019s local storage on this device and isn\u2019t sent anywhere.',
    },
  ],
  related: [
    { label: 'Goal Tracker', href: '/productivity/goal-tracker' },
    { label: 'Pomodoro Timer', href: '/productivity/pomodoro-timer' },
    { label: 'Focus Mode', href: '/productivity/focus-mode' },
    { label: 'Daily Planner', href: '/productivity/daily-planner' },
  ],
};

function last35Days(): Date[] {
  return Array.from({ length: 35 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (34 - i));
    return d;
  });
}

function lastNDays(n: number): Date[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (n - 1 - i));
    return d;
  });
}

export default function HabitTrackerPage() {
  const [habits, setHabits] = useLocalStorage<Habit[]>('ar-habits', []);
  const [name, setName] = useState('');
  const [celebration, setCelebration] = useState<StreakCelebrationData | null>(null);
  const addingRef = useRef(false);
  const week = useMemo(() => lastNDays(7), []);
  const month = useMemo(() => last35Days(), []);

  // Releases the add-guard only once the new habit has actually committed \u2014 not on a fixed
  // delay \u2014 so a second rapid trigger is blocked for the whole real race window.
  useEffect(() => {
    addingRef.current = false;
  }, [habits]);

  function addHabit() {
    // Guard against a rapid double-click/double-Enter creating two identical habits: `name`
    // is read from this closure and setName('') is an async state update, so a second
    // invocation firing before that clear commits would still see the same non-empty name.
    // The ref stays locked until the actual commit (see the effect below), which closes the
    // race regardless of how close together the two triggers land \u2014 not a timing guess.
    if (addingRef.current) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    addingRef.current = true;
    const habit: Habit = { id: crypto.randomUUID(), name: trimmed, color: HABIT_COLORS[habits.length % HABIT_COLORS.length], createdAt: new Date().toISOString(), completions: {} };
    setHabits((prev) => [...prev, habit]);
    setName('');
  }

  function toggleDay(habitId: string, key: string) {
    const todayKey = dateKey(new Date());
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const nextDone = !h.completions[key];
        const updated: Habit = { ...h, completions: { ...h.completions, [key]: nextDone } };
        if (nextDone && key === todayKey) {
          const prevBest = bestStreak(h);
          const nextStreak = currentStreak(updated);
          if (nextStreak > 0) {
            setCelebration({
              habitName: h.name,
              streak: nextStreak,
              isNewBest: nextStreak > prevBest,
            });
          }
        }
        return updated;
      })
    );
  }

  function removeHabit(id: string) {
    setHabits((prev) => prev.filter((h) => h.id !== id));
  }

  function addQuickHabit(label: string) {
    setHabits((prev) => {
      if (prev.some((h) => h.name.toLowerCase() === label.toLowerCase())) return prev;
      return [
        ...prev,
        {
          id: crypto.randomUUID(),
          name: label,
          color: HABIT_COLORS[prev.length % HABIT_COLORS.length],
          createdAt: new Date().toISOString(),
          completions: {},
        },
      ];
    });
  }

  const todayStr = dateKey(new Date());
  const doneTodayCount = habits.filter((h) => Boolean(h.completions[todayStr])).length;
  const anyAtRisk = habits.some((h) => !h.completions[todayStr] && (missedYesterday(h) || currentStreak(h) > 0));
  const habitFlameMood: FlameMood =
    habits.length > 0 && doneTodayCount === habits.length
      ? 'celebrate'
      : anyAtRisk
        ? 'streak-risk'
        : 'nudge';
  const habitCoachLine =
    habits.length === 0
      ? 'Pick a quick habit below or add your own to spark Day 1.'
      : doneTodayCount === habits.length
        ? `All ${habits.length} habits complete today — your streak is locked in!`
        : anyAtRisk
          ? `${habits.length - doneTodayCount} habit${habits.length - doneTodayCount === 1 ? '' : 's'} left today — check off to protect your streak.`
          : `${doneTodayCount} of ${habits.length} done today — tap a day tile to keep your streak burning.`;

  return (
    <ProductivityToolLayout
      toolName={tool.name}
      tagline={tool.tagline}
      description={tool.description}
      path="/productivity/habit-tracker"
      icon={Flame}
      breadcrumb={{ label: 'Habit Tracker' }}
      article={article}
    >
      <Card>
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-orange-400/20 bg-gradient-to-r from-orange-500/[0.08] via-amber-400/[0.04] to-[#168cff]/[0.06] px-3.5 py-2.5">
          <FlameCharacter mood={habitFlameMood} interactive className="h-20 w-20 sm:h-24 sm:w-24 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-navy-900 dark:text-white">
              {habits.length > 0 ? `${doneTodayCount}/${habits.length} done today` : 'Daily Flame Streak Coach'}
            </p>
            <p className="text-xs text-navy-600 dark:text-[#b7bfd3] leading-snug">{habitCoachLine}</p>
            {doneTodayCount > 0 && (
              <div className="mt-2">
                <ViralShareButton
                  title="My Study Streak — ALLROUNDER HELPER"
                  label="Share Streak"
                  url="https://allrounderhelper.vercel.app/productivity/habit-tracker"
                  text={`Locked in my study streak 🔥 ${doneTodayCount}/${habits.length} daily study habits done today on ALLROUNDER HELPER (100% free & ad-free):`}
                />
              </div>
            )}
          </div>
        </div>
        <div className="flex gap-2 mb-6">
          <input
            type="text"
            placeholder="Add a habit, e.g. Read for 20 minutes"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addHabit()}
            className="flex-1 rounded-xl border border-navy-200 dark:border-white/10 bg-white dark:bg-navy-900/60 px-4 py-2.5 outline-none focus:border-electric-500 focus:ring-2 focus:ring-electric-500/20"
          />
          <Button icon={<Plus size={16} />} onClick={addHabit}>Add</Button>
        </div>

        {habits.length === 0 ? (
          <div className="space-y-4">
            <EmptyState icon={Flame} title="Start your first habit" description="Tap a 1-click starter habit below or add your own above to ignite your streak." />
            <div className="flex flex-wrap justify-center gap-2">
              {['25m Deep Study', 'Read 10 Pages', 'Solve 5 Practice Problems', 'Revise Notes Daily'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => addQuickHabit(preset)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-navy-200/80 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-navy-700 hover:border-[#168cff] hover:text-[#168cff] dark:border-white/12 dark:bg-white/[0.06] dark:text-[#e2e7f5] transition-colors"
                >
                  <Plus size={12} />
                  {preset}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <AnimatePresence initial={false}>
            {habits.map((habit) => (
              <motion.div
                key={habit.id}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: habit.color }} />
                    <span className="font-medium">{habit.name}</span>
                    <span className="text-xs text-navy-500 dark:text-ink-500 rounded-full bg-navy-50 dark:bg-white/5 px-2 py-0.5">
                      🔥 {currentStreak(habit)} day streak
                    </span>
                    <span className="text-xs text-navy-500 dark:text-ink-500 rounded-full bg-navy-50 dark:bg-white/5 px-2 py-0.5">
                      🏆 Best {bestStreak(habit)}
                    </span>
                    {missedYesterday(habit) && (
                      <span className="text-xs text-red-500 rounded-full bg-red-500/10 px-2 py-0.5">Missed yesterday</span>
                    )}
                  </div>
                  <button onClick={() => removeHabit(habit.id)} aria-label="Remove habit" className="flex h-9 w-9 -mr-1.5 -mt-1 items-center justify-center rounded-lg text-navy-400 hover:bg-red-500/10 hover:text-red-500 shrink-0 transition-colors">
                    <Trash2 size={15} />
                  </button>
                </div>

                <div className="flex gap-4 mb-3 text-xs text-navy-500 dark:text-ink-500">
                  <span>This week: <strong className="text-navy-700 dark:text-ink-300">{completionRate(habit, 7)}%</strong></span>
                  <span>This month: <strong className="text-navy-700 dark:text-ink-300">{completionRate(habit, 30)}%</strong></span>
                </div>

                {/* Weekly view */}
                <div className="flex gap-1.5 mb-3">
                  {week.map((d) => {
                    const key = dateKey(d);
                    const done = habit.completions[key];
                    return (
                      <button
                        key={key}
                        onClick={() => toggleDay(habit.id, key)}
                        aria-pressed={!!done}
                        aria-label={`${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}, ${habit.name}, ${done ? 'completed' : 'not completed'}`}
                        className={clsx(
                          'flex-1 flex flex-col items-center gap-1 rounded-xl border py-2 text-xs transition-colors',
                          done ? 'text-white border-transparent' : 'border-navy-100 dark:border-white/10 text-navy-400 hover:border-electric-500'
                        )}
                        style={done ? { background: habit.color } : undefined}
                      >
                        <span aria-hidden="true">{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                        <span aria-hidden="true">{d.getDate()}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Monthly streak heatmap */}
                <div className="grid grid-cols-[repeat(35,minmax(0,1fr))] gap-1">
                  {month.map((d) => {
                    const key = dateKey(d);
                    const done = habit.completions[key];
                    return (
                      <div
                        key={key}
                        title={key}
                        className={clsx('aspect-square rounded-sm', !done && 'bg-navy-100 dark:bg-white/10')}
                        style={done ? { background: habit.color } : undefined}
                      />
                    );
                  })}
                </div>
              </motion.div>
            ))}
            </AnimatePresence>
          </div>
        )}
      </Card>
      <FlameStreakCelebration data={celebration} onClose={() => setCelebration(null)} />
    </ProductivityToolLayout>
  );
}
