import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Camera,
  ClipboardList,
  FileText,
  Flame,
  GraduationCap,
  History,
  LayoutDashboard,
  ListTodo,
  Palette,
  Search,
  Sparkles,
  Target,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FlameCharacter, type FlameMood } from '@/components/FlameCharacter';
import { HomeAttendanceCard } from '@/components/HomeAttendanceCard';
import { getOverallAttendance, useAttendanceTracker } from '@/features/academic/logic/attendanceTrackerStore';
import { MagneticWrapper } from '@/components/ui/MagneticWrapper';
import { TextScramble } from '@/components/ui/TextScramble';
import { WelcomeBackCard } from '@/components/WelcomeBackCard';
import { Seo, SITE_NAME } from '@/components/Seo';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
import { AffiliateRecommendationBar } from '@/features/affiliate/AffiliateRecommendationBar';
import { useRecentToolsStore } from '@/hooks/useRecentTools';
import { useProductivityInsights } from '@/hooks/useProductivityInsights';
import { usePreferencesStore } from '@/lib/store/preferences';
import { useCommandPaletteStore } from '@/lib/store/commandPalette';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { faqJsonLd } from '@/components/ToolArticle';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { getDailyQuote, getSmartStudyTip } from '@/data/flameCompanionData';
import { getAllSearchableItems, type SearchableItem } from '@/data/allToolsRegistry';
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

type ExploreCategory = 'All' | Exclude<SearchableItem['section'], 'Pages'>;

const EXPLORE_CATEGORIES: { id: ExploreCategory; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'Document Tools', label: 'PDF & Docs' },
  { id: 'Academic Tools', label: 'Academic' },
  { id: 'Productivity', label: 'Productivity' },
  { id: 'Creator Tools', label: 'Creator' },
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
  const { speak, stop, status: voiceStatus, supported: voiceSupported } = useMascotVoice();
  const [speakingQuote, setSpeakingQuote] = useState(false);
  const [exploreCategory, setExploreCategory] = useState<ExploreCategory>('All');
  const [toolFilter, setToolFilter] = useState('');
  const exploreScrollRef = useRef<HTMLDivElement>(null);

  const allExploreTools = useMemo(
    () => getAllSearchableItems().filter((item) => item.section !== 'Pages'),
    []
  );

  const filteredExploreTools = useMemo(() => {
    const q = toolFilter.trim().toLowerCase();
    return allExploreTools.filter((item) => {
      if (exploreCategory !== 'All' && item.section !== exploreCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q)
      );
    });
  }, [allExploreTools, exploreCategory, toolFilter]);

  function handleSelectExploreCategory(category: ExploreCategory) {
    setExploreCategory(category);
    if (exploreScrollRef.current) {
      exploreScrollRef.current.scrollLeft = 0;
    }
  }

  function stepExploreScroll(delta: number) {
    if (exploreScrollRef.current) {
      exploreScrollRef.current.scrollLeft += delta;
    }
  }

  const [recentTools] = useRecentToolsStore();
  const insights = useProductivityInsights();
  const [exams] = useLocalStorage<CountdownExam[]>('ar-exam-countdowns', []);
  const [assignments] = useLocalStorage<Assignment[]>('ar-assignments', []);
  const [goals] = useLocalStorage<Array<{ id: string; title: string; progress?: number; completed?: boolean }>>('ar-goals', []);
  const { state: attendanceState } = useAttendanceTracker();
  const attendanceOverall = useMemo(() => getOverallAttendance(attendanceState.subjects, attendanceState.targetPercent), [attendanceState.subjects, attendanceState.targetPercent]);

  const nextExam = exams
    .map((e) => ({ ...e, days: daysRemaining(e.date) }))
    .filter((e) => e.days >= 0)
    .sort((a, b) => a.days - b.days)[0];

  const pendingAssignments = assignments.filter((a) => a.status !== 'submitted').length;
  const activeGoal = goals.find((g) => !g.completed && (g.progress ?? 0) < 100);
  const hasLivePulse = Boolean(nextExam) || Boolean(activeGoal) || pendingAssignments > 0 || insights.streak > 0 || attendanceOverall.shortageCount > 0;

  const dailyQuote = getDailyQuote();
  const heroFlameMood: FlameMood =
    nextExam && nextExam.days <= 7
      ? 'focus'
      : insights.streak >= 3
        ? 'celebrate'
        : pendingAssignments > 0 && insights.streak === 0
          ? 'streak-risk'
          : nextExam && nextExam.days <= 14
            ? 'study'
            : 'nudge';
  const dailyXp = Math.min(100, insights.streak * 15 + recentTools.slice(0, 5).length * 10 + (activeGoal ? 10 : 0));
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
          <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-6">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-navy-500 dark:text-[#98a6c8]">
                <TextScramble text="YOUR STUDY SPACE" />
              </p>
              <h2 className="mt-1 font-sans text-[22px] font-semibold tracking-[-0.025em] text-navy-900 dark:text-white sm:text-[28px] leading-tight">
                {displayName ? `Welcome back, ${displayName.trim().replace(/[.!?]+$/, '')}.` : 'Open. Focus. Ace it.'}
              </h2>
              <p className="mt-1.5 max-w-[480px] text-[13px] sm:text-sm leading-relaxed text-navy-600 dark:text-[#b7bfd3]">
                Read PDFs edge-to-edge without ads, summarize chapters with AI, and keep your exam momentum high from one calm workspace.
              </p>
            </div>
            <Link
              to="/ai-assistant"
              aria-label="Open ALLROUNDER AI Assistant"
              className="group shrink-0 flex items-center justify-center -mr-1 sm:mr-1"
            >
              <FlameCharacter
                mood={heroFlameMood}
                interactive
                alt="ALLROUNDER AI companion"
                className="h-36 w-36 min-[400px]:h-40 min-[400px]:w-40 sm:h-52 sm:w-52 md:h-56 md:w-56"
              />
            </Link>
          </div>
          <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2">
            <MagneticWrapper>
              <Link
                to="/document-tools/pdf-reader"
                className="inline-flex items-center gap-2 rounded-[14px] bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_7px_20px_rgba(8,120,237,0.32)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <BookOpen size={15} />
                Open PDF Reader
              </Link>
            </MagneticWrapper>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-[14px] border border-navy-200/80 bg-white/70 px-3.5 py-2.5 text-xs font-medium text-navy-800 backdrop-blur-md transition-colors hover:border-[#168cff]/50 dark:border-white/15 dark:bg-white/8 dark:text-white/90 dark:hover:bg-white/14"
            >
              <LayoutDashboard size={14} className="text-[#168cff]" />
              Dashboard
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

        {/* Pain-First 3-Second Hook Strip (College + Inter/Entrance Exam instant wins) */}
        <section aria-label="Quick problem solvers" className="mt-3.5">
          <p className="mb-2 px-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-navy-500 dark:text-[#98a6c8]">
            Solve a headache in 10s — zero login
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Link
              to="/academic-tools/attendance-calculator"
              className="glass-card-premium min-w-0 rounded-2xl p-3 transition-all hover:border-emerald-500/50 active:scale-[0.98]"
            >
              <p className="text-xs font-semibold text-navy-900 dark:text-white truncate">75% Attendance Safe?</p>
              <p className="mt-0.5 text-[11px] text-navy-500 dark:text-[#98a6c8] truncate">Exact bunk &amp; recovery math</p>
            </Link>
            <Link
              to="/document-tools/pdf-reader"
              className="glass-card-premium min-w-0 rounded-2xl p-3 transition-all hover:border-[#168cff]/50 active:scale-[0.98]"
            >
              <p className="text-xs font-semibold text-navy-900 dark:text-white truncate">Ad-Free Exam PDFs</p>
              <p className="mt-0.5 text-[11px] text-navy-500 dark:text-[#98a6c8] truncate">Zero popups · Night mode</p>
            </Link>
            <Link
              to="/document-tools/passport-photo-maker"
              className="glass-card-premium min-w-0 rounded-2xl p-3 transition-all hover:border-orange-500/50 active:scale-[0.98]"
            >
              <p className="text-xs font-semibold text-navy-900 dark:text-white truncate">Exam Photo (50 KB)</p>
              <p className="mt-0.5 text-[11px] text-navy-500 dark:text-[#98a6c8] truncate">35×45mm JEE/NEET/College</p>
            </Link>
            <Link
              to="/academic-tools/marks-required-calculator"
              className="glass-card-premium min-w-0 rounded-2xl p-3 transition-all hover:border-violet-500/50 active:scale-[0.98]"
            >
              <p className="text-xs font-semibold text-navy-900 dark:text-white truncate">Marks Needed in Finals</p>
              <p className="mt-0.5 text-[11px] text-navy-500 dark:text-[#98a6c8] truncate">Hit target CGPA or %</p>
            </Link>
          </div>
        </section>

        {/* 1-Tap All-Tools Hub — Reach any of 40+ tools in a single tap without nested menus */}
        <section aria-label="All tools 1-tap launcher" className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-sans text-[15px] font-semibold tracking-tight text-navy-900 dark:text-[#f5f6fa]">
              All tools — 1 tap
            </h3>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  type="search"
                  value={toolFilter}
                  onChange={(e) => setToolFilter(e.target.value)}
                  placeholder="Quick filter…"
                  aria-label="Filter all tools"
                  className="w-36 sm:w-44 rounded-full border border-navy-200/80 bg-white/80 pl-7 pr-2.5 py-1 text-[11.5px] text-navy-800 placeholder:text-navy-400 focus:border-[#168cff] focus:outline-none dark:border-white/12 dark:bg-white/8 dark:text-white dark:placeholder:text-[#8d96ab]"
                />
              </div>
              <span className="text-xs text-navy-500 dark:text-[#9298a8]">
                {filteredExploreTools.length} tools
              </span>
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => stepExploreScroll(-430)}
                  aria-label="Scroll tools left"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-navy-200/80 bg-white/80 text-navy-700 hover:border-[#168cff]/50 hover:text-[#0878ed] dark:border-white/12 dark:bg-white/8 dark:text-[#d5d8e2]"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => stepExploreScroll(430)}
                  aria-label="Scroll tools right"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-navy-200/80 bg-white/80 text-navy-700 hover:border-[#168cff]/50 hover:text-[#0878ed] dark:border-white/12 dark:bg-white/8 dark:text-[#d5d8e2]"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="mb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar overscroll-x-contain">
            {EXPLORE_CATEGORIES.map((cat) => {
              const active = exploreCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectExploreCategory(cat.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium border ${
                    active
                      ? 'border-[#168cff]/60 bg-[#0878ed] text-white'
                      : 'border-navy-200/80 bg-white/75 text-navy-600 hover:border-[#168cff]/45 dark:border-white/12 dark:bg-white/6 dark:text-[#b7bfd3]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {filteredExploreTools.length === 0 ? (
            <p className="rounded-xl border border-navy-200/60 bg-white/60 px-3 py-2.5 text-xs text-navy-500 dark:border-white/10 dark:bg-white/5 dark:text-[#9298a8]">
              No matching tools — clear filter to see all {allExploreTools.length} tools.
            </p>
          ) : (
            <div
              ref={exploreScrollRef}
              className="grid grid-flow-col grid-rows-2 auto-cols-[185px] sm:auto-cols-[205px] gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar overscroll-x-contain pb-1"
            >
              {filteredExploreTools.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    to={item.path}
                    className="glass-card-premium group flex items-center gap-2.5 rounded-[14px] px-2.5 py-2 sm:px-3 sm:py-2.5 hover:border-[#168cff]/50"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white shadow-sm">
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-sans text-[12px] font-semibold leading-tight truncate text-navy-900 group-hover:text-[#0878ed] dark:text-[#f5f6fa] dark:group-hover:text-[#3ba0ff]">
                        {item.title}
                      </h4>
                      <p className="mt-0.5 text-[10.5px] leading-tight text-navy-500 dark:text-[#9298a8] line-clamp-1">
                        {item.subtitle}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Live Study Pulse pills */}
        {hasLivePulse && (
          <div className="mt-3.5 flex flex-wrap gap-2">
            {attendanceOverall.shortageCount > 0 && (
              <Link
                to="/academic-tools/attendance-calculator"
                className="glass-card-premium inline-flex items-center gap-2 rounded-full border-rose-500/35 px-3.5 py-1.5 text-xs text-rose-700 hover:border-rose-500/60 dark:text-rose-300"
              >
                <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
                <span>
                  <strong>{attendanceOverall.shortageCount}</strong> {attendanceOverall.shortageCount === 1 ? 'subject' : 'subjects'} below {attendanceState.targetPercent}%
                </span>
              </Link>
            )}
            {nextExam && (
              <Link
                to="/productivity/exam-countdown"
                className="glass-card-premium inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-navy-700 hover:border-[#168cff]/50 dark:text-ink-200"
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
                className="glass-card-premium inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-navy-700 hover:border-[#168cff]/50 dark:text-ink-200"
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
                className="glass-card-premium inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-navy-700 hover:border-[#168cff]/50 dark:text-ink-200"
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
        <section className="mt-4 glass-card-premium rounded-[18px] border border-orange-400/20 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <FlameCharacter
                mood={insights.streak >= 3 ? 'celebrate' : 'study'}
                alt=""
                interactive
                className="h-16 w-16 sm:h-20 sm:w-20 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-orange-500/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-orange-500 dark:text-orange-400">
                    <Flame size={11} className="shrink-0" />
                    Flame Daily Coach
                  </span>
                  {voiceSupported && (
                    <button
                      type="button"
                      onClick={toggleReadDailyTip}
                      aria-label={voiceStatus === 'speaking' ? 'Mute Flame voice' : 'Unmute and listen to Flame'}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-navy-200/80 px-2 py-0.5 text-[10px] font-medium text-navy-500 transition-colors hover:border-[#168cff] hover:text-[#168cff] dark:border-white/12 dark:text-[#b7bfd3]"
                    >
                      {voiceStatus === 'speaking' ? <Volume2 size={11} className="text-[#168cff]" /> : <VolumeX size={11} />}
                      {voiceStatus === 'speaking' ? 'Mute' : 'Listen'}
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[13.5px] sm:text-sm font-medium text-navy-800 dark:text-[#f5f6fa] leading-snug">
                  {smartTip.tip}
                </p>
                <p className="mt-1 text-[11.5px] italic text-navy-500 dark:text-[#9298a8] leading-relaxed">
                  “{dailyQuote}”
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 max-w-[160px] overflow-hidden rounded-full bg-navy-200/70 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-[#168cff] transition-all duration-500"
                      style={{ width: `${Math.max(8, dailyXp)}%` }}
                    />
                  </div>
                  <span className="whitespace-nowrap text-[10.5px] font-semibold text-orange-500 dark:text-orange-400">
                    {dailyXp}/100 Study XP
                  </span>
                </div>
              </div>
            </div>
            <Link
              to={smartTip.ctaHref}
              className="w-full sm:w-auto justify-center shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#168cff]/14 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-[#0878ed] transition-all hover:bg-[#168cff]/22 active:scale-[0.98] dark:text-[#3ba0ff]"
            >
              {smartTip.ctaLabel}
              <ArrowRight size={13} />
            </Link>
          </div>
        </section>

        {/* Everyday College Attendance Tracker (1-tap Present/Absent) */}
        <HomeAttendanceCard />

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
