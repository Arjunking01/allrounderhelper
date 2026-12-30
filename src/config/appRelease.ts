/**
 * Central Android companion app release metadata.
 *
 * Because the Android APK is a live-updating shell pointing at
 * https://allrounderhelper.vercel.app, routine web updates stream automatically
 * without rebuilding or reinstalling the APK. Only bump LATEST_ANDROID_VERSION_CODE
 * when you publish a newer native APK (e.g., new permissions or WebView features).
 */
export const LATEST_ANDROID_VERSION_CODE = 1;
export const LATEST_ANDROID_VERSION_NAME = '1.0.0';

/**
 * Optional public direct-download URL for the signed Android APK
 * (e.g. https://github.com/<user>/<repo>/releases/latest/download/ALLROUNDER-HELPER.apk).
 * Set `VITE_ANDROID_APK_URL` in Vercel Environment Variables, or place
 * `ALLROUNDER-HELPER.apk` inside `public/` to auto-enable 1-tap APK install.
 */
export const DEFAULT_GITHUB_APK_URL =
  'https://github.com/Arjunking01/allrounderhelper/releases/latest/download/ALLROUNDER-HELPER.apk';

export const CONFIGURED_ANDROID_APK_URL: string =
  (import.meta.env.VITE_ANDROID_APK_URL as string | undefined)?.trim() || DEFAULT_GITHUB_APK_URL;

export const LOCAL_FALLBACK_APK_PATH = '/ALLROUNDER-HELPER.apk';

export interface AndroidAppInfo {
  isNativeApp: boolean;
  versionName: string | null;
  versionCode: number | null;
}

const ANDROID_UA_REGEX = /AllrounderHelperAndroid\/([\d.]+)\s*\(vc:(\d+)\)/i;

export function detectAndroidNativeApp(): AndroidAppInfo {
  if (typeof navigator === 'undefined') {
    return { isNativeApp: false, versionName: null, versionCode: null };
  }
  const match = navigator.userAgent.match(ANDROID_UA_REGEX);
  if (!match) {
    return { isNativeApp: false, versionName: null, versionCode: null };
  }
  const parsedCode = Number.parseInt(match[2], 10);
  return {
    isNativeApp: true,
    versionName: match[1] || null,
    versionCode: Number.isFinite(parsedCode) ? parsedCode : null,
  };
}

/**
 * Detects Android devices even when Chrome's "Desktop site" toggle is enabled
 * (which strips "Android" from navigator.userAgent and reports Linux x86_64).
 */
export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const uaDataPlatform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform;
  return (
    /Android/i.test(ua) ||
    uaDataPlatform === 'Android' ||
    (navigator.maxTouchPoints > 0 && /Linux/i.test(ua) && !/CrOS/i.test(ua))
  );
}
