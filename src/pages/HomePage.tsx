import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  CalendarClock,
  Camera,
  ClipboardList,
  FileText,
  Flame,
  GraduationCap,
  History,
  ListTodo,
  Palette,
  Search,
  Sparkles,
  Target,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import aiAvatar from '@/assets/ai-character/allrounder-ai-avatar.png';
import { WelcomeBackCard } from '@/components/WelcomeBackCard';
import { Seo, SITE_NAME } from '@/components/Seo';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
import { AffiliateRecommendationBar } from '@/features/affiliate/AffiliateRecommendationBar';
import { useRecentToolsStore } from '@/hooks/useRecentTools';
import { useProductivityInsights } from '@/hooks/useProductivityInsights';
import { usePreferencesStore } from '@/lib/store/preferences';
import { useCommandPaletteStore } from '@/lib/store/commandPalette';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { faqJsonLd } from '@/components/ToolArticle';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { getDailyQuote, getSmartStudyTip } from '@/data/flameCompanionData';
import type { CountdownExam } from '@/features/productivity/logic/examCountdownTypes';
import { daysRemaining } from '@/features/productivity/logic/examCountdownTypes';
import type { Assignment } from '@/features/productivity/logic/assignmentTypes';

const QUICK_ACCESS = [
  {
    icon: BookOpen,
    title: 'PDF Reader',
    desc: 'Ad-free fullscreen & AI summary',
    href: '/document-tools/pdf-reader',
    accent: 'from-[#2699ff]/20 to-[#0878ed]/10 text-[#3ba0ff]',
  },
  {
    icon: Calculator,
    title: 'CGPA Calculator',
    desc: 'Semester & cumulative grades',
    href: '/academic-tools/cgpa-calculator',
    accent: 'from-violet-500/20 to-indigo-500/10 text-violet-400',
  },
  {
    icon: Timer,
    title: 'Focus Mode',
    desc: 'Distraction-free study sprints',
    href: '/productivity/focus-mode',
    accent: 'from-emerald-500/20 to-teal-500/10 text-emerald-400',
  },
  {
    icon: Camera,
    title: 'Passport Photo',
    desc: 'Exam size, exact KB & 4×6 sheet',
    href: '/document-tools/passport-photo-maker',
    accent: 'from-amber-500/20 to-orange-500/10 text-amber-400',
  },
];

const WORKSPACES = [
  {
    eyebrow: 'STUDY',
    icon: GraduationCap,
    title: 'Academic Tools',
    desc: 'CGPA, SGPA, attendance & marks.',
    href: '/academic-tools',
  },
  {
    eyebrow: 'PRODUCTIVITY',
    icon: ListTodo,
    title: 'Focus & Planners',
    desc: 'Exams, habits, goals & timers.',
    href: '/productivity',
  },
  {
    eyebrow: 'DOCUMENTS',
    icon: FileText,
    title: 'PDF & Docs',
    desc: 'Ad-free reader, merge, OCR & photo.',
    href: '/document-tools',
  },
  {
    eyebrow: 'CREATOR',
    icon: Palette,
    title: 'Creator Tools',
    desc: 'Palettes, DPI & safe-zone tools.',
    href: '/creator-tools',
  },
];

const WORKFLOW_PILLS = [
  { label: 'Exam countdown', href: '/productivity/exam-countdown' },
  { label: 'Habit streak', href: '/productivity/habit-tracker' },
  { label: 'Assignment tracker', href: '/productivity/assignment-tracker' },
  { label: 'Unlock PDF', href: '/document-tools/unlock-pdf' },
  { label: 'Study planner', href: '/productivity/study-planner' },
];

const HOME_FAQS = [
  {
    question: 'Is ALLROUNDER HELPER free to use?',
    answer: 'Yes. Every calculator, planner, document utility, and fullscreen PDF reader runs free in your browser with no account required.',
  },
  {
    question: 'Where is my data stored?',
    answer: 'Your notes, tasks, recent PDFs, and preferences stay locally on your device in browser storage and IndexedDB.',
  },
  {
    question: 'Can I read PDFs offline like a native app?',
    answer: 'Yes. Install ALLROUNDER HELPER as a PWA to open recent PDFs offline in zero-chrome fullscreen reading mode with Night and Sepia themes.',
  },
];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning. Ready for a focused session?';
  if (hour < 18) return 'Good afternoon. Your study toolkit is ready.';
  return 'Good evening. One calm session at a time.';
}

export default function HomePage() {
  const displayName = usePreferencesStore((s) => s.displayName);
  const openCommandPalette = useCommandPaletteStore((s) => s.open);
  const reduceMotion = useReducedMotion();
  const { speak, stop, status: voiceStatus, supported: voiceSupported } = useMascotVoice();
  const [speakingQuote, setSpeakingQuote] = useState(false);

  const [recentTools] = useRecentToolsStore();
  const insights = useProductivityInsights();
  const [exams] = useLocalStorage<CountdownExam[]>('ar-exam-countdowns', []);
  const [assignments] = useLocalStorage<Assignment[]>('ar-assignments', []);
  const [goals] = useLocalStorage<Array<{ id: string; title: string; progress?: number; completed?: boolean }>>('ar-goals', []);

  const nextExam = exams
    .map((e) => ({ ...e, days: daysRemaining(e.date) }))
    .filter((e) => e.days >= 0)
    .sort((a, b) => a.days - b.days)[0];

  const pendingAssignments = assignments.filter((a) => a.status !== 'submitted').length;
  const activeGoal = goals.find((g) => !g.completed && (g.progress ?? 0) < 100);
  const hasLivePulse = Boolean(nextExam) || Boolean(activeGoal) || pendingAssignments > 0 || insights.streak > 0;

  const dailyQuote = getDailyQuote();
  const smartTip = getSmartStudyTip({
    nextExamName: nextExam?.name,
    nextExamDays: nextExam?.days,
    activeGoalTitle: activeGoal?.title,
    streak: insights.streak,
    pendingAssignments,
  });

  function toggleReadDailyTip() {
    if (voiceStatus === 'speaking' || speakingQuote) {
      stop();
      setSpeakingQuote(false);
      return;
    }
    setSpeakingQuote(true);
    speak(`${smartTip.tip} ${dailyQuote}`, { assumeEnabled: true });
  }

  return (
    <>
      <Seo
        title={`${SITE_NAME} — Calm, Focused Student & Productivity Workspace`}
        description="Calculate, plan, read PDFs edge-to-edge, and study smarter with ALLROUNDER HELPER — free academic calculators, AI study assistant, and document utilities."
        path="/"
        jsonLd={faqJsonLd(HOME_FAQS)}
      />

      <main className="mx-auto w-full max-w-[1040px] px-4 pt-4 pb-4 sm:px-6 sm:pt-6">
        {/* First-visit onboarding card (keeps onboarding tests green) */}
        <FirstVisitWelcomeCard />
        {/* Full-screen Flame cloud check-in on genuine return visits */}
        <WelcomeBackCard />

        {/* Compact Topline + Quick Search */}
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-sans text-[26px] font-semibold tracking-[-0.03em] text-navy-900 dark:text-[#f5f6fa] sm:text-[30px]">
              Home
            </h1>
            <p className="mt-0.5 text-[13px] text-navy-500 dark:text-[#9298a8]">
              {getTimeGreeting()}
            </p>
          </div>
          <button
            type="button"
            onClick={openCommandPalette}
            className="glass-card-premium flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2 text-left text-xs text-navy-500 transition-colors hover:border-[#168cff]/50 dark:text-[#9298a8] sm:w-64"
          >
            <span className="flex items-center gap-2 truncate">
              <Search size={14} className="shrink-0 text-[#168cff]" />
              <span>Search 40+ tools…</span>
            </span>
            <kbd className="hidden rounded-md border border-navy-200/80 px-1.5 py-0.5 font-mono text-[10px] text-navy-400 dark:border-white/15 dark:text-white/45 sm:inline">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Signature Frosted Glass Hero Card with larger lively Flame companion */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="glass-hero-surface relative overflow-hidden rounded-[22px] p-5 sm:p-7"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-12 h-64 w-64 rounded-full bg-gradient-to-br from-orange-500/20 via-[#168cff]/20 to-transparent blur-3xl"
          />
          <Link
            to="/ai-assistant"
            aria-label="Open ALLROUNDER AI Assistant"
            className="group absolute right-2 bottom-2 sm:right-5 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 z-10 flex items-center justify-center transition-transform duration-300 hover:scale-105 active:scale-95"
          >
            <motion.img
              src={aiAvatar}
              alt="ALLROUNDER AI companion"
              animate={reduceMotion ? undefined : { y: [0, -5, 0] }}
              transition={reduceMotion ? undefined : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
              className="h-28 w-28 sm:h-40 sm:w-40 object-contain drop-shadow-[0_10px_28px_rgba(255,138,0,0.45)] select-none"
            />
          </Link>
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-navy-500 dark:text-[#98a6c8]">
            YOUR STUDY SPACE
          </p>
          <h2 className="mt-1 font-sans text-[22px] font-semibold tracking-[-0.025em] text-navy-900 dark:text-white sm:text-[27px] pr-24 sm:pr-44">
            {displayName ? `Welcome back, ${displayName}.` : 'Open. Focus. Ace it.'}
          </h2>
          <p className="mt-1.5 max-w-[460px] pr-28 sm:pr-44 text-[13px] sm:text-sm leading-relaxed text-navy-600 dark:text-[#b7bfd3]">
            Read PDFs edge-to-edge without ads, summarize chapters with AI, and keep your exam momentum high from one calm workspace.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              to="/document-tools/pdf-reader"
              className="inline-flex items-center gap-2 rounded-[14px] bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_7px_20px_rgba(8,120,237,0.32)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <BookOpen size={15} />
              Open PDF Reader
            </Link>
            <Link
              to="/ai-assistant"
              className="inline-flex items-center gap-1.5 rounded-[14px] border border-navy-200/80 bg-white/70 px-3.5 py-2.5 text-xs font-medium text-navy-800 backdrop-blur-md transition-colors hover:border-[#168cff]/50 dark:border-white/15 dark:bg-white/8 dark:text-white/90 dark:hover:bg-white/14"
            >
              <Sparkles size={14} className="text-[#168cff]" />
              Ask AI
              <ArrowUpRight size={13} className="opacity-70" />
            </Link>
          </div>
        </motion.section>

        {/* Live Study Pulse pills */}
        {hasLivePulse && (
          <div className="mt-3.5 flex flex-wrap gap-2">
            {nextExam && (
              <Link
                to="/productivity/exam-countdown"
                className="glass-card-premium inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-navy-700 hover:border-[#168cff]/50 dark:text-ink-200"
              >
                <CalendarClock size={13} className="text-[#168cff]" />
                <span>
                  <strong>{nextExam.name}</strong> in {nextExam.days === 0 ? 'today' : `${nextExam.days}d`}
                </span>
              </Link>
            )}
            {activeGoal && (
              <Link
                to="/productivity/goal-tracker"
                className="glass-card-premium inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-navy-700 hover:border-[#168cff]/50 dark:text-ink-200"
              >
                <Target size={13} className="text-emerald-400" />
                <span className="max-w-[180px] truncate">
                  Daily goal: <strong>{activeGoal.title}</strong>
                </span>
              </Link>
            )}
            {pendingAssignments > 0 && (
              <Link
                to="/productivity/assignment-tracker"
                className="glass-card-premium inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-navy-700 hover:border-[#168cff]/50 dark:text-ink-200"
              >
                <ClipboardList size={13} className="text-amber-400" />
                <span>{pendingAssignments} open assignment{pendingAssignments === 1 ? '' : 's'}</span>
              </Link>
            )}
            {insights.streak > 0 && (
              <Link
                to="/productivity/habit-tracker"
                className="glass-card-premium inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-navy-700 hover:border-orange-400/50 dark:text-ink-200"
              >
                <Flame size={13} className="text-orange-400" />
                <span>{insights.streak}-day study streak</span>
              </Link>
            )}
          </div>
        )}

        {/* Flame's Daily Study Coach + Quote Card (muted by default, 1-tap unmute) */}
        <section className="mt-4 glass-card-premium rounded-[18px] border border-orange-400/20 px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-orange-500 dark:text-orange-400">
                  <Flame size={11} />
                  Flame Daily Coach
                </span>
                {voiceSupported && (
                  <button
                    type="button"
                    onClick={toggleReadDailyTip}
                    aria-label={voiceStatus === 'speaking' ? 'Mute Flame voice' : 'Unmute and listen to Flame'}
                    className="inline-flex items-center gap-1 rounded-full border border-navy-200/80 px-2 py-0.5 text-[10px] font-medium text-navy-500 transition-colors hover:border-[#168cff] hover:text-[#168cff] dark:border-white/12 dark:text-[#b7bfd3]"
                  >
                    {voiceStatus === 'speaking' ? <Volume2 size={11} className="text-[#168cff]" /> : <VolumeX size={11} />}
                    {voiceStatus === 'speaking' ? 'Mute' : 'Listen'}
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-[13px] font-medium text-navy-800 dark:text-[#f5f6fa] leading-snug">
                {smartTip.tip}
              </p>
              <p className="mt-1 text-[11px] italic text-navy-500 dark:text-[#9298a8]">
                “{dailyQuote}”
              </p>
            </div>
            <Link
              to={smartTip.ctaHref}
              className="shrink-0 inline-flex items-center gap-1 self-center rounded-xl bg-[#168cff]/12 px-3 py-2 text-[11px] font-semibold text-[#0878ed] transition-colors hover:bg-[#168cff]/20 dark:text-[#3ba0ff]"
            >
              {smartTip.ctaLabel}
              <ArrowRight size={12} />
            </Link>
          </div>
        </section>

        {/* Quick Access Grid */}
        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="font-sans text-[15px] font-semibold tracking-tight text-navy-900 dark:text-[#f5f6fa]">
              Quick access
            </h3>
            <span className="text-xs text-navy-500 dark:text-[#9298a8]">Most popular</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            {QUICK_ACCESS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className="glass-card-premium group flex flex-col rounded-[16px] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#168cff]/45"
                >
                  <div
                    className={`mb-2.5 flex h-9 w-9 items-center justify-center rounded-[11px] border border-white/15 bg-gradient-to-br ${item.accent}`}
                  >
                    <Icon size={18} />
                  </div>
                  <h4 className="font-sans text-[13px] font-semibold text-navy-900 group-hover:text-[#0878ed] dark:text-[#f5f6fa] dark:group-hover:text-[#3ba0ff]">
                    {item.title}
                  </h4>
                  <p className="mt-0.5 text-[11px] leading-snug text-navy-500 dark:text-[#9298a8] line-clamp-2">
                    {item.desc}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Made for your day — Compact 2x2 Workspace Cards on mobile & desktop */}
        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="font-sans text-[15px] font-semibold tracking-tight text-navy-900 dark:text-[#f5f6fa]">
              Explore workspaces
            </h3>
            <span className="text-xs text-navy-500 dark:text-[#9298a8]">4 suites · 40+ tools</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {WORKSPACES.map((ws) => {
              const Icon = ws.icon;
              return (
                <Link
                  key={ws.href}
                  to={ws.href}
                  className="glass-card-premium group flex items-center gap-2.5 sm:gap-3.5 rounded-[16px] p-3 sm:p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#168cff]/45"
                >
                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-[11px] border border-navy-200/70 bg-navy-100/70 text-[#0878ed] dark:border-white/12 dark:bg-white/8 dark:text-[#3ba0ff]">
                    <Icon size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[9px] font-semibold tracking-[0.12em] uppercase text-navy-400 dark:text-[#8d96ab]">
                      {ws.eyebrow}
                    </p>
                    <h4 className="font-sans text-[13px] sm:text-sm font-semibold text-navy-900 group-hover:text-[#0878ed] dark:text-[#f5f6fa] dark:group-hover:text-[#3ba0ff] truncate">
                      {ws.title}
                    </h4>
                    <p className="mt-0.5 text-[11px] leading-snug text-navy-500 dark:text-[#9298a8] line-clamp-1">
                      {ws.desc}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Recent Activity (compact) */}
        {recentTools.length > 0 && (
          <section className="mt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="font-sans text-[15px] font-semibold tracking-tight text-navy-900 dark:text-[#f5f6fa]">
                Jump back in
              </h3>
              <span className="text-xs text-navy-500 dark:text-[#9298a8]">
                {recentTools.length} recent
              </span>
            </div>
            <div className="glass-card-premium rounded-[16px] px-3.5 py-1">
              <ul className="divide-y divide-navy-200/60 dark:divide-white/8">
                {recentTools.slice(0, 4).map((tool) => (
                  <li key={tool.path}>
                    <Link
                      to={tool.path}
                      className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-[#168cff]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-navy-100/80 text-navy-600 dark:bg-white/8 dark:text-[#b7bfd3]">
                          <History size={15} />
                        </div>
                        <p className="truncate text-[13px] font-medium text-navy-900 dark:text-[#f5f6fa]">
                          {tool.title}
                        </p>
                      </div>
                      <ArrowUpRight size={14} className="shrink-0 text-navy-400 dark:text-white/40" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Compact Workflow Shortcuts */}
        <section className="mt-5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-navy-400 dark:text-[#8d96ab] mr-1">
            Quick jumps:
          </span>
          {WORKFLOW_PILLS.map((pill) => (
            <Link
              key={pill.href}
              to={pill.href}
              className="rounded-full border border-navy-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-navy-600 transition-colors hover:border-[#168cff]/50 hover:text-[#0878ed] dark:border-white/12 dark:bg-white/6 dark:text-[#b7bfd3] dark:hover:text-white"
            >
              {pill.label}
            </Link>
          ))}
        </section>

        <div className="mt-5">
          <AffiliateRecommendationBar context="home" />
        </div>
      </main>
    </>
  );
}
