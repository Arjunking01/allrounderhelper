import { Link } from 'react-router-dom';
import { BookOpen, Home } from 'lucide-react';
import { FlameCharacter } from '@/components/FlameCharacter';
import { Seo } from '@/components/Seo';

export default function NotFoundPage() {
  return (
    <div className="noise-bg min-h-[65vh] flex items-center justify-center px-4 py-10">
      <Seo title="Page Not Found" description="The page you're looking for doesn't exist." path="/404" noindex />
      <div className="glass-hero-surface text-center max-w-md w-full rounded-[24px] p-6 sm:p-8">
        <FlameCharacter
          mood="search"
          interactive
          alt="ALLROUNDER Flame searching for this page"
          className="h-40 w-40 mx-auto mb-3"
        />
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">404</h1>
        <p className="mt-2 text-sm text-navy-500 dark:text-ink-400">
          This page doesn’t exist or may have moved. Jump right back into your workspace below.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white text-xs sm:text-sm font-semibold px-5 py-2.5 shadow-[0_8px_22px_rgba(8,120,237,0.35)] hover:brightness-110 transition-all"
          >
            <Home size={15} />
            Back to Home
          </Link>
          <Link
            to="/document-tools/pdf-reader"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-navy-200/80 bg-white/70 px-4 py-2.5 text-xs sm:text-sm font-medium text-navy-800 hover:border-[#168cff]/50 dark:border-white/15 dark:bg-white/8 dark:text-white/90"
          >
            <BookOpen size={15} className="text-[#168cff]" />
            PDF Reader
          </Link>
        </div>
      </div>
    </div>
  );
}
