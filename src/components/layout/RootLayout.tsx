import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { Header } from './Header';
import { Footer } from './Footer';
import { OnboardingTour } from '@/components/OnboardingTour';
import { FloatingAiButton } from '@/components/FloatingAiButton';
import { InstallBanner } from '@/components/InstallBanner';
import { PwaUpdateToast } from '@/components/PwaUpdateToast';
import { FloatingBottomNav } from './FloatingBottomNav';
import { HubSwitcher } from './HubSwitcher';
import { NotificationOptInCard } from '@/components/NotificationOptInCard';
import { usePwaReminderScheduler } from '@/hooks/usePwaReminderScheduler';
import { hasPendingLaunchedPdf, subscribeLaunchedPdf } from '@/features/document/logic/pdfLibraryDb';
import { markSubjectById } from '@/features/academic/logic/attendanceTrackerStore';

export function RootLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const isAiChatRoute = location.pathname.startsWith('/ai-assistant');
  usePwaReminderScheduler();
  const mainRef = useRef<HTMLDivElement>(null);
  const isFirstRender = useRef(true);
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.__arApplyNativeAttendanceMark = (subjectId: string, status: 'present' | 'absent') => {
      if (subjectId && (status === 'present' || status === 'absent')) {
        markSubjectById(subjectId, status);
      }
    };
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.__arApplyNativeAttendanceMark = undefined;
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    // Move focus to the new page's content on navigation so screen reader and
    // keyboard users land somewhere sensible, without stealing focus on first load.
    if (isFirstRender.current) {
      isFirstRender.current = false;
    } else {
      mainRef.current?.focus();
    }
  }, [location.pathname]);

  // PWA File Handling API: route OS-launched .pdf files (queued in main.tsx) to the reader.
  useEffect(() => {
    const openReader = () => navigate('/document-tools/pdf-reader?launch=file');
    if (hasPendingLaunchedPdf()) openReader();
    return subscribeLaunchedPdf(openReader);
  }, [navigate]);

  // Service Worker notification click deep-link listener (smooth SPA navigation).
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    function handleSwMessage(event: MessageEvent) {
      const data = event.data as {
        type?: string;
        url?: string;
        subjectId?: string;
        status?: 'present' | 'absent';
      } | null;
      if (data?.type === 'AR_NOTIFICATION_NAVIGATE' && typeof data.url === 'string' && data.url.startsWith('/')) {
        navigate(data.url);
        return;
      }
      if (
        data?.type === 'AR_ATTENDANCE_QUICK_MARK' &&
        typeof data.subjectId === 'string' &&
        (data.status === 'present' || data.status === 'absent')
      ) {
        markSubjectById(data.subjectId, data.status);
      }
    }

    async function drainPendingAttendanceMarks() {
      if (typeof caches === 'undefined') return;
      try {
        const cache = await caches.open('ar-pending-attendance-marks-v1');
        const res = await cache.match('/_pending_attendance_marks');
        if (!res) return;
        const items = (await res.json()) as Array<{ subjectId?: string; status?: 'present' | 'absent' }>;
        await cache.delete('/_pending_attendance_marks');
        if (Array.isArray(items)) {
          for (const item of items) {
            if (item?.subjectId && (item.status === 'present' || item.status === 'absent')) {
              markSubjectById(item.subjectId, item.status);
            }
          }
        }
      } catch {
        // Non-fatal.
      }
    }

    void drainPendingAttendanceMarks();
    const onVis = () => {
      if (document.visibilityState === 'visible') void drainPendingAttendanceMarks();
    };
    document.addEventListener('visibilitychange', onVis);
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [navigate]);

  return (
    <div className="flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[300] focus:rounded-xl focus:bg-electric-500 focus:text-white focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Header />
      {isOffline && (
        <div role="status" aria-live="polite" className="bg-amber-500/15 border-b border-amber-500/25 px-4 py-1.5 text-center text-xs font-medium text-amber-800 dark:text-amber-200">
          You’re offline — local tools, Attendance Tracker & cached PDFs still work.
        </div>
      )}
      <div id="main-content" ref={mainRef} tabIndex={-1} className="flex-1 min-w-0 w-full outline-none">
        <HubSwitcher />
        <Outlet />
      </div>
      {!isAiChatRoute && <Footer />}
      <OnboardingTour />
      <FloatingAiButton />
      <PwaUpdateToast />
      <InstallBanner />
      <NotificationOptInCard />
      <FloatingBottomNav />
    </div>
  );
}
