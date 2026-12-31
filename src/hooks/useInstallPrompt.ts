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

interface NativeAndroidUpdateBridge {
  downloadAndInstallUpdate?: (apkUrl: string) => void;
}

export type ApkUpdateStatus = 'idle' | 'downloading' | 'permission' | 'installing' | 'error';

declare global {
  interface Window {
    AndroidUpdateBridge?: NativeAndroidUpdateBridge;
    __arOnApkUpdateStatus?: (status: string, progress: number) => void;
  }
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
 * Unified app install & native Android in-app self-updater hook.
 *
 * - On Android browsers: offers 1-tap direct APK install from same-origin `/api/download-apk`
 *   (falling back cleanly to PWA install if unavailable).
 * - Inside the installed Android Companion APK: automatically checks `/api/apk-version`
 *   on launch & resume, shows a 1-tap "Update App" banner whenever a newer native APK is
 *   published, and uses `AndroidUpdateBridge.downloadAndInstallUpdate()` to stream & launch
 *   Android's native Package Installer directly inside the app (never opening Downloads).
 */
export function useInstallPrompt() {
  const androidApp = useMemo(() => detectAndroidNativeApp(), []);
  const [deferredEvent, setDeferredEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [resolvedApkUrl, setResolvedApkUrl] = useState<string>('');
  const [serverVersionCode, setServerVersionCode] = useState<number>(LATEST_ANDROID_VERSION_CODE);
  const [latestVersionName, setLatestVersionName] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<ApkUpdateStatus>('idle');
  const [updateProgress, setUpdateProgress] = useState<number>(0);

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

  // Listen for live download/install status callbacks from AndroidUpdateBridge.
  useEffect(() => {
    if (!androidApp.isNativeApp || typeof window === 'undefined') return;
    window.__arOnApkUpdateStatus = (status: string, progress: number) => {
      if (status === 'downloading' || status === 'permission' || status === 'installing' || status === 'error') {
        setUpdateStatus(status);
        setUpdateProgress(Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : 0);
      }
    };
    return () => {
      window.__arOnApkUpdateStatus = undefined;
    };
  }, [androidApp.isNativeApp]);

  // Inside the native Android APK: automatically check `/api/apk-version` on launch & resume.
  useEffect(() => {
    if (!androidApp.isNativeApp) return;
    let cancelled = false;

    async function checkLiveApkVersion() {
      try {
        const res = await fetch('/api/apk-version', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          versionCode?: number;
          versionName?: string | null;
          apkUrl?: string;
        };
        if (cancelled) return;
        if (typeof data.versionCode === 'number' && data.versionCode > 0) {
          setServerVersionCode(Math.max(LATEST_ANDROID_VERSION_CODE, data.versionCode));
          setLatestVersionName(data.versionName || `1.0.${data.versionCode}`);
          setResolvedApkUrl(data.apkUrl || CONFIGURED_ANDROID_APK_URL);
        }
      } catch {
        // Non-fatal — offline or transient network error.
      }
    }

    void checkLiveApkVersion();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkLiveApkVersion();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [androidApp.isNativeApp]);

  // On Android browsers: verify the same-origin APK endpoint is live before offering APK install.
  useEffect(() => {
    if (!isAndroidDevice() || androidApp.isNativeApp) return;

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

  const effectiveTargetVersion = Math.max(LATEST_ANDROID_VERSION_CODE, serverVersionCode);
  const updateAvailable = Boolean(
    androidApp.isNativeApp &&
      androidApp.versionCode !== null &&
      androidApp.versionCode < effectiveTargetVersion &&
      (resolvedApkUrl || CONFIGURED_ANDROID_APK_URL) &&
      !updateDismissed
  );

  const triggerApkUpdate = useCallback(() => {
    const targetUrl = resolvedApkUrl || CONFIGURED_ANDROID_APK_URL;
    if (!targetUrl || typeof document === 'undefined') return;

    // Inside the native Android APK: stream & launch the system installer directly in-app!
    if (
      androidApp.isNativeApp &&
      typeof window !== 'undefined' &&
      typeof window.AndroidUpdateBridge?.downloadAndInstallUpdate === 'function'
    ) {
      setUpdateStatus('downloading');
      setUpdateProgress(2);
      window.AndroidUpdateBridge.downloadAndInstallUpdate(targetUrl);
      return;
    }

    const link = document.createElement('a');
    link.href = targetUrl;
    link.download = 'ALLROUNDER-HELPER.apk';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, [androidApp.isNativeApp, resolvedApkUrl]);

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
    latestVersionName,
    updateStatus,
    updateProgress,
    promptInstall,
    triggerUpdate: triggerApkUpdate,
    dismiss,
    dismissUpdate,
  };
}
