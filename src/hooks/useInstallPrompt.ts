import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CONFIGURED_ANDROID_APK_URL,
  LATEST_ANDROID_VERSION_CODE,
  LOCAL_FALLBACK_APK_PATH,
  detectAndroidNativeApp,
  isAndroidDevice,
} from '@/config/appRelease';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const SESSION_DISMISS_KEY = 'ar-install-banner-session-dismissed';
const SESSION_UPDATE_DISMISS_KEY = 'ar-apk-update-banner-dismissed';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

/**
 * Unified app install & native Android update hook.
 *
 * - On browsers (Chrome / Edge / Android): ALWAYS uses Chrome's instant 1-tap
 *   `beforeinstallprompt` (WebAPK) so tapping "Install App" installs ALLROUNDER HELPER
 *   directly onto the home screen as an app — NEVER downloading a raw `.apk` file.
 * - Inside the optional installed Android Companion APK: hides the install banner
 *   completely, streams all web updates live from Vercel automatically, and only
 *   shows an in-place "Update App" banner if a newer native `versionCode` is published.
 */
export function useInstallPrompt() {
  const androidApp = useMemo(() => detectAndroidNativeApp(), []);
  const [deferredEvent, setDeferredEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [resolvedApkUrl, setResolvedApkUrl] = useState<string>('');
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(SESSION_DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [updateDismissed, setUpdateDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(SESSION_UPDATE_DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installed, setInstalled] = useState(() => isRunningStandalone() || androidApp.isNativeApp);

  // Verify the same-origin APK download endpoint is live before offering APK install
  // (prevents ever sending users to a 404 page; falls back smoothly to 1-tap PWA install).
  useEffect(() => {
    if (!isAndroidDevice() && !androidApp.isNativeApp) return;

    let cancelled = false;
    (async () => {
      const candidates = [CONFIGURED_ANDROID_APK_URL, LOCAL_FALLBACK_APK_PATH].filter(Boolean);
      for (const candidate of candidates) {
        try {
          const res = await fetch(candidate, { method: 'HEAD', cache: 'no-store' });
          const contentType = res.headers.get('content-type') || '';
          if (!cancelled && res.ok && !contentType.includes('text/html')) {
            setResolvedApkUrl(candidate);
            return;
          }
        } catch {
          // Try next candidate or fall back to PWA install.
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [androidApp.isNativeApp]);

  useEffect(() => {
    if (isRunningStandalone() || androidApp.isNativeApp) {
      setInstalled(true);
      return;
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [androidApp.isNativeApp]);

  const updateAvailable = Boolean(
    androidApp.isNativeApp &&
      androidApp.versionCode !== null &&
      androidApp.versionCode < LATEST_ANDROID_VERSION_CODE &&
      resolvedApkUrl &&
      !updateDismissed
  );

  const triggerApkUpdate = useCallback(() => {
    if (!resolvedApkUrl || typeof document === 'undefined') return;
    const link = document.createElement('a');
    link.href = resolvedApkUrl;
    link.download = 'ALLROUNDER-HELPER.apk';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, [resolvedApkUrl]);

  const isAndroidBrowser = isAndroidDevice() && !androidApp.isNativeApp && !installed;
  const useAndroidApkInstall = Boolean(isAndroidBrowser && resolvedApkUrl);

  const promptInstall = useCallback(async () => {
    if (useAndroidApkInstall) {
      triggerApkUpdate();
      return;
    }
    if (!deferredEvent) return;
    await deferredEvent.prompt();
    const choice = await deferredEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstalled(true);
    }
    setDeferredEvent(null);
  }, [deferredEvent, triggerApkUpdate, useAndroidApkInstall]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateDismissed(true);
    try {
      window.sessionStorage.setItem(SESSION_UPDATE_DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  return {
    canInstall: !dismissed && !installed && (useAndroidApkInstall || !!deferredEvent),
    isAndroidApkInstall: useAndroidApkInstall,
    updateAvailable,
    promptInstall,
    triggerUpdate: triggerApkUpdate,
    dismiss,
    dismissUpdate,
  };
}
