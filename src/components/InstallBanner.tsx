import { AnimatePresence, motion } from 'framer-motion';
import { Download, Loader2, RefreshCw, X } from 'lucide-react';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';

/**
 * Branded bottom-anchored install & in-app Android self-update popup featuring
 * the ALLROUNDER HELPER logo.
 *
 * - On Android browsers: triggers direct same-origin APK install (`/api/download-apk`).
 * - Inside an outdated native Android APK: automatically detects newer GitHub releases
 *   via `/api/apk-version`, streams the APK in-app with live progress, and launches
 *   Android's native Package Installer right on screen without opening Downloads.
 */
export function InstallBanner() {
  const {
    canInstall,
    isAndroidApkInstall,
    updateAvailable,
    latestVersionName,
    updateStatus,
    updateProgress,
    promptInstall,
    triggerUpdate,
    dismiss,
    dismissUpdate,
  } = useInstallPrompt();

  const visible = updateAvailable || canInstall;
  const isDownloading = updateAvailable && updateStatus === 'downloading';

  const subtitle = updateAvailable
    ? updateStatus === 'downloading'
      ? `Downloading update (${updateProgress}%) — installer opens automatically.`
      : updateStatus === 'permission'
        ? 'Allow ALLROUNDER HELPER once to install updates directly inside the app.'
        : updateStatus === 'installing'
          ? 'Opening Android update prompt — all your study data stays intact.'
          : updateStatus === 'error'
            ? 'Update download interrupted. Tap Retry to try again.'
            : 'Tap Update to install right inside the app — zero data loss.'
    : isAndroidApkInstall
      ? "Open WhatsApp PDFs fullscreen & get native alerts. Tap 'Download anyway' if Chrome asks."
      : 'Install as an app for ad-free fullscreen PDFs & instant daily study.';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          data-floating-ui
          data-install-banner
          role="region"
          aria-label={updateAvailable ? 'App update available' : 'Install app'}
          className="fixed inset-x-3 z-[200] sm:inset-x-auto sm:left-4 sm:max-w-sm"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="glass-panel rounded-2xl border border-[#168cff]/35 p-3.5 shadow-[0_14px_36px_rgba(0,0,0,0.38)]">
            <div className="flex items-center gap-3">
              <img
                src="/icons/icon-192.png"
                alt="ALLROUNDER HELPER logo"
                className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-md border border-white/15"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-navy-900 dark:text-ink-100 leading-tight truncate">
                  {updateAvailable
                    ? `Update Ready${latestVersionName ? ` · v${latestVersionName}` : ''}`
                    : 'Install ALLROUNDER HELPER'}
                </p>
                <p className="text-[11px] text-navy-500 dark:text-ink-400 mt-0.5 leading-snug">
                  {subtitle}
                </p>
              </div>
              <button
                type="button"
                disabled={isDownloading}
                onClick={updateAvailable ? triggerUpdate : promptInstall}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white text-xs font-semibold px-3.5 py-2 shadow-[0_6px_16px_rgba(8,120,237,0.35)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-75"
              >
                {isDownloading ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : updateAvailable ? (
                  <RefreshCw size={13} />
                ) : (
                  <Download size={13} />
                )}
                {isDownloading
                  ? `${updateProgress}%`
                  : updateAvailable
                    ? updateStatus === 'error'
                      ? 'Retry'
                      : 'Update'
                    : 'Install App'}
              </button>
              <button
                type="button"
                onClick={updateAvailable ? dismissUpdate : dismiss}
                aria-label={updateAvailable ? 'Dismiss update prompt' : 'Dismiss install prompt for this session'}
                className="shrink-0 rounded-lg p-1 text-navy-400 hover:text-navy-600 dark:text-ink-500 dark:hover:text-ink-300 transition-colors"
              >
                <X size={15} />
              </button>
            </div>
            {isDownloading && (
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-navy-200/70 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2699ff] to-[#0878ed] transition-all duration-200"
                  style={{ width: `${Math.max(4, updateProgress)}%` }}
                />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
