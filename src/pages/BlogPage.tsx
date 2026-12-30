import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Calculator, Camera, Flame, ShieldCheck } from 'lucide-react';
import { Seo, SITE_URL } from '@/components/Seo';
import { Breadcrumbs, breadcrumbJsonLd } from '@/components/ui/Breadcrumbs';

const PLAYBOOKS = [
  {
    icon: BookOpen,
    tag: 'Exam Reading',
    title: 'How to Revise Lecture PDFs Faster Without Ads or Distractions',
    summary:
      'Open notes edge-to-edge in Zero-Chrome PDF Reader, switch to Night or Sepia mode for late-night revision, and use AI PDF Summary to recap key points before solving past papers.',
    cta: 'Open PDF Reader',
    href: '/document-tools/pdf-reader',
  },
  {
    icon: Calculator,
    tag: 'Grades & GPA',
    title: 'How CGPA & SGPA Are Really Calculated (and How to Raise Yours)',
    summary:
      'High-credit subjects move your CGPA far more than 1-credit labs. Enter your semester credits to see your exact standing, then use Marks Required to find the exact exam score you need.',
    cta: 'Open CGPA Calculator',
    href: '/academic-tools/cgpa-calculator',
  },
  {
    icon: ShieldCheck,
    tag: 'Attendance',
    title: 'The 75% Attendance Rule Explained: Safe Bunking vs. Recovery Math',
    summary:
      'Missing two classes early in the semester hurts much more than missing two near finals. Check your live margin before skipping so you never fall below your college threshold.',
    cta: 'Check Attendance Margin',
    href: '/academic-tools/attendance-calculator',
  },
  {
    icon: Flame,
    tag: 'Study Habits',
    title: 'Building an Exam-Week Study Streak That Actually Sticks',
    summary:
      'Pair one small daily habit (like 25 minutes of revision) with Focus Mode sprints. Logging each day grows your Flame streak and turns last-minute panic into calm routine.',
    cta: 'Start Habit Streak',
    href: '/productivity/habit-tracker',
  },
  {
    icon: Camera,
    tag: 'Exam Portals',
    title: 'Exam Application Checklist: Exact-KB Passport Photo & Compressed PDFs',
    summary:
      'College and entrance portals reject files over 50 KB or 200 KB. Crop to 35×45 mm Indian exam size, lock your exact KB target, and export a 4×6 print sheet in seconds — all offline.',
    cta: 'Open Passport Photo Maker',
    href: '/document-tools/passport-photo-maker',
  },
];

export default function BlogPage() {
  return (
    <div className="noise-bg">
      <Seo
        title="Study Guides & Exam Playbooks"
        description="Practical student guides on ad-free PDF revision, CGPA math, 75% attendance planning, exam-week habits, and portal photo/PDF prep."
        path="/blog"
        jsonLd={breadcrumbJsonLd([{ label: 'Study Guides' }], SITE_URL)}
      />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-3 sm:pt-5">
        <Breadcrumbs items={[{ label: 'Study Guides' }]} />
      </div>
      <header className="mx-auto max-w-5xl px-4 sm:px-6 pt-3 pb-4">
        <h1 className="text-2xl sm:text-3xl font-semibold">Study Guides &amp; Playbooks</h1>
        <p className="mt-1.5 text-sm text-navy-500 dark:text-ink-400 max-w-2xl">
          Short, practical workflows paired directly with live ALLROUNDER HELPER tools so you spend less time figuring out what to do and more time finishing it.
        </p>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pb-8 sm:pb-12">
        <div className="grid gap-3 sm:grid-cols-2">
          {PLAYBOOKS.map((guide) => {
            const Icon = guide.icon;
            return (
              <article
                key={guide.href}
                className="glass-card-premium flex flex-col justify-between rounded-[18px] p-4 sm:p-5 transition-all hover:border-[#168cff]/45"
              >
                <div>
                  <div className="mb-2.5 flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white">
                      <Icon size={16} />
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#0878ed] dark:text-[#3ba0ff]">
                      {guide.tag}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold leading-snug text-navy-900 dark:text-[#f5f6fa]">
                    {guide.title}
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-navy-500 dark:text-[#9298a8]">
                    {guide.summary}
                  </p>
                </div>
                <div className="mt-4">
                  <Link
                    to={guide.href}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0878ed] hover:underline dark:text-[#3ba0ff]"
                  >
                    {guide.cta}
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
