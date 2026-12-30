import { Link } from 'react-router-dom';
import { BookOpen, LayoutDashboard, WifiOff } from 'lucide-react';
import { FlameCharacter } from '@/components/FlameCharacter';
import { Seo } from '@/components/Seo';

export default function OfflinePage() {
  return (
    <div className="noise-bg min-h-[65vh] flex items-center justify-center px-4 py-10">
      <Seo title="You're offline" description="ALLROUNDER HELPER works offline for previously visited tools." path="/offline" />
      <div className="glass-hero-surface text-center max-w-md w-full rounded-[24px] p-6 sm:p-8">
        <div className="relative mx-auto mb-3 flex h-36 w-36 items-center justify-center">
          <FlameCharacter
            mood="streak-risk"
            alt="ALLROUNDER Flame waiting for connection"
            className="h-44 w-44"
          />
          <span className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/20 text-amber-400 border border-amber-400/30 backdrop-blur-md">
            <WifiOff size={15} />
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">You’re offline</h1>
        <p className="mt-2 text-sm text-navy-500 dark:text-ink-400 leading-relaxed">
          No connection right now — your saved PDFs, calculators, notes, and local study data still work offline.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            to="/document-tools/pdf-reader"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white text-xs sm:text-sm font-semibold px-5 py-2.5 shadow-[0_8px_22px_rgba(8,120,237,0.35)] hover:brightness-110 transition-all"
          >
            <BookOpen size={15} />
            Open Offline PDFs
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-navy-200/80 bg-white/70 px-4 py-2.5 text-xs sm:text-sm font-medium text-navy-800 hover:border-[#168cff]/50 dark:border-white/15 dark:bg-white/8 dark:text-white/90"
          >
            <LayoutDashboard size={15} className="text-[#168cff]" />
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
