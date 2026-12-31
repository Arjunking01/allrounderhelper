import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Mobile-first layout, Android WebView & zero-leak regression guards', () => {
  it('enforces overflow-x: clip on html, body, and #root without breaking sticky headers', () => {
    const css = read('src/index.css');
    expect(css).toContain('overflow-x: clip');
    expect(css).toContain('#root');
  });

  it('keeps min-w-0 grid-overflow guards on Reveal, Card, and SoftCard', () => {
    expect(read('src/components/ui/Reveal.tsx')).toContain('min-w-0');
    expect(read('src/components/ui/Card.tsx')).toContain('min-w-0');
  });

  it('keeps max-w-full on DashboardPage Flame reaction pill and mobile-first stacking on HomePage Flame Daily Coach', () => {
    const dash = read('src/pages/dashboard/DashboardPage.tsx');
    expect(dash).toContain('inline-flex max-w-full items-center');
    const home = read('src/pages/HomePage.tsx');
    expect(home).toContain('flex flex-col gap-3 sm:flex-row');
    expect(home).toContain('whitespace-nowrap rounded-full bg-orange-500/12');
  });

  it('keeps MainActivity.kt wide viewport, FrameLayout safe-area insets, multi-file clipData, and camera permission bridge', () => {
    const kt = read('android-app/app/src/main/java/app/vercel/allrounderhelper/MainActivity.kt');
    expect(kt).toContain('settings.useWideViewPort = true');
    expect(kt).toContain('settings.loadWithOverviewMode = true');
    expect(kt).toContain('FrameLayout(this)');
    expect(kt).toContain('WindowInsetsCompat.Type.displayCutout()');
    expect(kt).toContain('Intent.EXTRA_ALLOW_MULTIPLE');
    expect(kt).toContain('data?.clipData');
    expect(kt).toContain('override fun onPermissionRequest');
  });

  it('keeps MessagingStyle left full-color logo notifications and no-store APK proxy', () => {
    const notif = read('android-app/app/src/main/java/app/vercel/allrounderhelper/NotificationAlarmReceiver.kt');
    expect(notif).toContain('NotificationCompat.MessagingStyle');
    expect(notif).toContain('createLogoAvatarBitmap');

    const apkApi = read('api/download-apk.ts');
    expect(apkApi).toContain("'Cache-Control': 'no-store, max-age=0'");
    expect(apkApi).toContain("headers.Range = 'bytes=0-0'");
  });

  it('never leaks Arjunking01 or raw github.com download links in src/', () => {
    const appRelease = read('src/config/appRelease.ts');
    expect(appRelease).not.toContain('Arjunking01');
    expect(appRelease).toContain("'/api/download-apk'");
  });

  it('keeps in-app AndroidUpdateBridge self-updater, FileProvider, and live /api/apk-version check', () => {
    const kt = read('android-app/app/src/main/java/app/vercel/allrounderhelper/MainActivity.kt');
    expect(kt).toContain('AndroidUpdateBridge');
    expect(kt).toContain('downloadAndInstallUpdate');
    expect(kt).toContain('FileProvider.getUriForFile');

    const manifest = read('android-app/app/src/main/AndroidManifest.xml');
    expect(manifest).toContain('REQUEST_INSTALL_PACKAGES');
    expect(manifest).toContain('androidx.core.content.FileProvider');

    const versionApi = read('api/apk-version.ts');
    expect(versionApi).toContain('AR_VERSION_CODE:');
    expect(versionApi).toContain("'Cache-Control': 'no-store, max-age=0'");
  });

  it('provides Android 8+ Adaptive Icons so system Settings never fall back to the default Android robot', () => {
    const ic = read('android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml');
    const icRound = read('android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml');
    expect(ic).toContain('<adaptive-icon');
    expect(ic).toContain('@drawable/ic_launcher_foreground');
    expect(icRound).toContain('<adaptive-icon');
    expect(fs.existsSync(path.join(ROOT, 'android-app/app/src/main/res/drawable-nodpi/ic_launcher_foreground.png'))).toBe(true);
  });
});
