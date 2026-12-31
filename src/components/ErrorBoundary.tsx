import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Home, RotateCcw } from 'lucide-react';
import { FlameCharacter } from '@/components/FlameCharacter';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  isChunkError: boolean;
}

function looksLikeChunkLoadError(error: Error): boolean {
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    msg.includes('chunkloaderror') ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk')
  );
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, isChunkError: looksLikeChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('ALLROUNDER HELPER caught an error:', error, info);
    if (looksLikeChunkLoadError(error) && typeof window !== 'undefined') {
      try {
        const last = Number(sessionStorage.getItem('ar-chunk-reload-ts') || '0');
        if (!Number.isFinite(last) || Date.now() - last > 30_000) {
          sessionStorage.setItem('ar-chunk-reload-ts', String(Date.now()));
          window.location.reload();
        }
      } catch {
        // Fall through to the Flame recovery screen.
      }
    }
  }

  render() {
    if (this.state.hasError) {
      const { isChunkError } = this.state;
      return (
        <div className="noise-bg min-h-[65vh] flex items-center justify-center px-4 py-10">
          <div className="glass-hero-surface text-center max-w-md w-full rounded-[24px] p-6 sm:p-8">
            <FlameCharacter
              mood={isChunkError ? 'nudge' : 'streak-risk'}
              alt="ALLROUNDER Flame recovery"
              className="h-44 w-44 mx-auto mb-3"
            />
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              {isChunkError ? 'New update ready' : 'Something went wrong'}
            </h1>
            <p className="mt-2.5 text-sm text-navy-500 dark:text-ink-400 leading-relaxed">
              {isChunkError
                ? 'A newer version of ALLROUNDER HELPER was just published. Tap below to refresh — your saved study data stays intact.'
                : 'This screen hit an unexpected snag. Your saved PDFs, notes, and streaks are completely safe.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white text-xs sm:text-sm font-semibold px-5 py-2.5 shadow-[0_8px_22px_rgba(8,120,237,0.35)] hover:brightness-110 transition-all"
              >
                <RotateCcw size={15} />
                {isChunkError ? 'Update & Reload' : 'Reload page'}
              </button>
              <a
                href="/"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-navy-200/80 bg-white/70 px-4 py-2.5 text-xs sm:text-sm font-medium text-navy-800 hover:border-[#168cff]/50 dark:border-white/15 dark:bg-white/8 dark:text-white/90"
              >
                <Home size={15} className="text-[#168cff]" />
                Back to Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
