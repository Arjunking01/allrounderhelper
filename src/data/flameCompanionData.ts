export interface FlameSuggestion {
  title: string;
  subtitle: string;
  path: string;
  badge: string;
}

export interface StreakFlameTier {
  level: 1 | 2 | 3 | 4;
  label: string;
  headline: string;
  glowColor: string;
  ringClass: string;
  scale: number;
  emberCount: number;
}

const DAILY_QUOTES: readonly string[] = [
  'Small focused sessions every day beat one panicked all-nighter before exams.',
  'Open the notes, set a 25-minute timer, and let momentum do the heavy lifting.',
  'Consistency compounds quietly — every single page you finish today counts.',
  'You do not need motivation to start; starting is what creates motivation.',
  'Protect your focus like your grades depend on it — because they do.',
  'One clear topic mastered today is worth five skimmed tomorrow.',
  'Your future self on exam morning will thank you for the 20 minutes you put in now.',
  'Clutter steals energy. Clear your desk, open the PDF, and lock in.',
  'Discipline is just keeping the promise you made to yourself yesterday.',
  'Every top scorer was once staring at page one of a tough chapter.',
  'Progress over perfection — check off one habit and watch the streak grow.',
  'Deep focus for one hour beats four distracted hours with your phone buzzing.',
  'Read actively, summarize in your own words, and test yourself early.',
  'A strong streak starts with refusing to skip today.',
  'Break the syllabus into tiny wins and knock them down one by one.',
  'Calm preparation beats last-minute stress every single time.',
  'Turn exam pressure into a simple checklist — then finish the first item.',
  'Show up on the hard days; that is where real confidence is built.',
  'Every calculation, note, and revision block stacks in your favor.',
  'Stay curious, stay steady, and keep your study flame burning bright.',
  'Twenty honest minutes of study right now changes the whole mood of your day.',
  'You are closer to mastering this subject than you think — keep going.',
  'Plan the day in two minutes so you never waste an hour wondering what is next.',
  'Strong habits turn exam week from chaos into routine.',
];

export function getDailyQuote(date = new Date()): string {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
  return DAILY_QUOTES[Math.abs(dayOfYear) % DAILY_QUOTES.length];
}

export function getStreakFlameTier(streak: number): StreakFlameTier {
  if (streak >= 14) {
    return {
      level: 4,
      label: 'Supernova Flame',
      headline: 'Legendary consistency!',
      glowColor: 'rgba(255, 115, 0, 0.65)',
      ringClass: 'from-amber-400 via-orange-500 to-rose-500',
      scale: 1.28,
      emberCount: 10,
    };
  }
  if (streak >= 7) {
    return {
      level: 3,
      label: 'Inferno Streak',
      headline: 'Your study flame is roaring!',
      glowColor: 'rgba(255, 132, 0, 0.55)',
      ringClass: 'from-yellow-400 via-orange-500 to-red-500',
      scale: 1.18,
      emberCount: 8,
    };
  }
  if (streak >= 3) {
    return {
      level: 2,
      label: 'Steady Blaze',
      headline: 'Momentum is locking in!',
      glowColor: 'rgba(255, 162, 24, 0.45)',
      ringClass: 'from-amber-300 via-orange-400 to-orange-600',
      scale: 1.1,
      emberCount: 6,
    };
  }
  return {
    level: 1,
    label: 'Spark Ignited',
    headline: 'Day one of something great!',
    glowColor: 'rgba(255, 184, 56, 0.35)',
    ringClass: 'from-yellow-300 via-amber-400 to-orange-500',
    scale: 1.0,
    emberCount: 4,
  };
}

const ROUTE_SUGGESTIONS: Array<{ match: string; suggestions: FlameSuggestion[] }> = [
  {
    match: '/document-tools/pdf-reader',
    suggestions: [
      {
        title: 'Lock in with Focus Mode',
        subtitle: 'Pair your PDF reading with a distraction-free 25-min study sprint.',
        path: '/productivity/focus-mode',
        badge: 'Study Boost',
      },
      {
        title: 'Set your Exam Countdown',
        subtitle: 'Track days left to your mid exams and get automatic reminders.',
        path: '/productivity/exam-countdown',
        badge: 'Exam Prep',
      },
    ],
  },
  {
    match: '/document-tools/passport-photo-maker',
    suggestions: [
      {
        title: 'Compress PDF for Portal Upload',
        subtitle: 'Need your exam form or certificate under a strict KB limit too?',
        path: '/document-tools/compress-pdf',
        badge: 'Related Tool',
      },
      {
        title: 'Combine Scans into One PDF',
        subtitle: 'Merge admit card or mark-sheet photos cleanly in Image to PDF.',
        path: '/document-tools/image-to-pdf',
        badge: 'Next Step',
      },
    ],
  },
  {
    match: '/document-tools/',
    suggestions: [
      {
        title: 'Read Ad-Free in PDF Reader',
        subtitle: 'Open study PDFs edge-to-edge with AI summaries and Night Mode.',
        path: '/document-tools/pdf-reader',
        badge: 'Popular',
      },
      {
        title: 'Track Your Daily Study Streak',
        subtitle: 'Log today’s revision in Habit Tracker and level up your Flame.',
        path: '/productivity/habit-tracker',
        badge: 'Explore',
      },
    ],
  },
  {
    match: '/academic-tools/cgpa-calculator',
    suggestions: [
      {
        title: 'Marks Required Calculator',
        subtitle: 'Find the exact score needed in upcoming exams to hit your target GPA.',
        path: '/academic-tools/marks-required-calculator',
        badge: 'Related Tool',
      },
      {
        title: 'Build a Study Plan',
        subtitle: 'Turn your target grades into a clear chapter-by-chapter schedule.',
        path: '/productivity/study-planner',
        badge: 'Next Step',
      },
    ],
  },
  {
    match: '/academic-tools/',
    suggestions: [
      {
        title: 'Check Safe Attendance Margin',
        subtitle: 'See how many classes you can miss or need to stay above 75%.',
        path: '/academic-tools/attendance-calculator',
        badge: 'Related Tool',
      },
      {
        title: 'Read Notes Without Ads',
        subtitle: 'Try the fullscreen zero-chrome PDF Reader with built-in AI summaries.',
        path: '/document-tools/pdf-reader',
        badge: 'Explore',
      },
    ],
  },
  {
    match: '/productivity/habit-tracker',
    suggestions: [
      {
        title: 'Start a 25-Min Pomodoro',
        subtitle: 'Knock out your daily study habit right now with a focused timer.',
        path: '/productivity/pomodoro-timer',
        badge: 'Action',
      },
      {
        title: 'Review Your Goal Tracker',
        subtitle: 'Align your daily habits with your big semester milestones.',
        path: '/productivity/goal-tracker',
        badge: 'Related Tool',
      },
    ],
  },
  {
    match: '/productivity/',
    suggestions: [
      {
        title: 'Keep Your Flame Alive',
        subtitle: 'Check off today’s study habit and grow your personal-best streak.',
        path: '/productivity/habit-tracker',
        badge: 'Streak',
      },
      {
        title: 'Open Zero-Chrome PDF Reader',
        subtitle: 'Jump straight into your lecture notes with Night Mode & AI Summary.',
        path: '/document-tools/pdf-reader',
        badge: 'Explore',
      },
    ],
  },
  {
    match: '/creator-tools/',
    suggestions: [
      {
        title: 'Passport & Exam Photo Maker',
        subtitle: 'Resize & compress photos to exact KB limits in seconds.',
        path: '/document-tools/passport-photo-maker',
        badge: 'Explore',
      },
      {
        title: 'Compress Images Locally',
        subtitle: 'Shrink PNG/JPG assets without losing sharpness or uploading files.',
        path: '/document-tools/image-compressor',
        badge: 'Related Tool',
      },
    ],
  },
];

export function getContextualFlameSuggestion(pathname: string, recentPaths: string[] = []): FlameSuggestion | null {
  if (pathname === '/' || pathname.startsWith('/ai-assistant') || pathname === '/settings') return null;

  const matchedGroup = ROUTE_SUGGESTIONS.find((entry) => pathname.startsWith(entry.match));
  if (!matchedGroup) return null;

  // Prefer a suggestion the user hasn't opened most recently, to drive genuine exploration.
  const recentSet = new Set(recentPaths.slice(0, 3));
  const fresh = matchedGroup.suggestions.find((s) => s.path !== pathname && !recentSet.has(s.path));
  return fresh ?? matchedGroup.suggestions.find((s) => s.path !== pathname) ?? null;
}

export function getSmartStudyTip(params: {
  nextExamName?: string;
  nextExamDays?: number;
  activeGoalTitle?: string;
  streak: number;
  pendingAssignments: number;
}): { tip: string; ctaLabel: string; ctaHref: string } {
  if (params.nextExamName && typeof params.nextExamDays === 'number' && params.nextExamDays <= 14) {
    return {
      tip:
        params.nextExamDays === 0
          ? `${params.nextExamName} is today — do a calm 15-minute formula skim in PDF Reader.`
          : `${params.nextExamName} is in ${params.nextExamDays}d — pair PDF Reader AI Summary with one 25-min Focus sprint.`,
      ctaLabel: 'Open PDF Reader',
      ctaHref: '/document-tools/pdf-reader',
    };
  }
  if (params.pendingAssignments > 0) {
    return {
      tip: `You have ${params.pendingAssignments} open assignment${params.pendingAssignments === 1 ? '' : 's'} — finish the smallest one first to spark momentum.`,
      ctaLabel: 'Open Assignments',
      ctaHref: '/productivity/assignment-tracker',
    };
  }
  if (params.activeGoalTitle) {
    return {
      tip: `Stay locked on "${params.activeGoalTitle}" — even 20 focused minutes today keeps your streak alive.`,
      ctaLabel: 'Check Goal Tracker',
      ctaHref: '/productivity/goal-tracker',
    };
  }
  if (params.streak > 0) {
    return {
      tip: `You’re on a ${params.streak}-day streak! Log today’s habit to grow your Flame even brighter.`,
      ctaLabel: 'Open Habit Tracker',
      ctaHref: '/productivity/habit-tracker',
    };
  }
  return {
    tip: 'Build a winning exam routine: track 1 daily study habit and read notes ad-free in PDF Reader.',
    ctaLabel: 'Start Habit Streak',
    ctaHref: '/productivity/habit-tracker',
  };
}
