import { detectAndroidNativeApp } from '@/config/appRelease';
import { copyToClipboard } from '@/lib/clipboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Settings as SettingsIcon, Sun, Moon, Monitor, Download, Share2, Upload, Trash2, Database, Globe, Volume2, HelpCircle, Compass, Bell } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Card, SoftCard } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { HoldToConfirmButton } from '@/components/ui/HoldToConfirmButton';
import { useThemeStore } from '@/lib/store/theme';
import { usePreferencesStore, ACCENT_HEX, type AccentColor } from '@/lib/store/preferences';
import { useOnboardingTourStore } from '@/lib/store/onboardingTour';
import { useToast } from '@/components/ToastProvider';
import { downloadBlob } from '@/features/document/logic/fileUtils';
import { playUiSound } from '@/lib/audio/uiSound';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import {
  getNotificationPermission,
  loadNotificationPrefs,
  requestNotificationPermission,
  sendTestNotification,
  updateNotificationPrefs,
  type NotificationCategory,
  type NotificationPermissionState,
  type NotificationPreferences,
} from '@/services/notificationService';

const AR_KEY_PREFIX = 'ar-';

// A genuine "Export all data" backup is inherently bounded by this origin's localStorage
// quota (typically a few MB, well under this), since it's a snapshot of what's already
// there. This guard isn't for a legitimate backup — it's for a student mis-selecting the
// wrong file (any large unrelated JSON, or a renamed file of another type entirely) in the
// file picker. Without it, `FileReader` + `JSON.parse` on the full file runs unconditionally
// before any content validation, and can freeze the tab for a large-enough file. Mirrors the
// same pre-read size check already used for "Import chat" in AiAssistantPage.tsx.
const MAX_IMPORT_FILE_SIZE = 20 * 1024 * 1024; // 20MB

function collectAllData(): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(AR_KEY_PREFIX)) {
      try {
        data[key] = JSON.parse(localStorage.getItem(key) ?? 'null');
      } catch {
        data[key] = localStorage.getItem(key);
      }
    }
  }
  return data;
}

function storageSizeBytes(): number {
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(AR_KEY_PREFIX)) total += (localStorage.getItem(key)?.length ?? 0) * 2;
  }
  return total;
}

export default function SettingsPage() {
  const { theme, setTheme } = useThemeStore();
  const {
    accent, setAccent,
    reduceMotion, setReduceMotion,
    displayName, setDisplayName,
    uiSoundEnabled, setUiSoundEnabled,
    uiSoundVolume, setUiSoundVolume,
    voiceEnabled, setVoiceEnabled,
  } = usePreferencesStore();
  const { showToast } = useToast();
  const { speak, supported: voiceSupported } = useMascotVoice();
  const openOnboardingTour = useOnboardingTourStore((s) => s.open);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const voiceSectionRef = useRef<HTMLDivElement>(null);
  const [voiceHighlight, setVoiceHighlight] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() => getNotificationPermission());
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() => loadNotificationPrefs());

  // Phase 1.3 Fix C: the mascot's speaker control links here (`/settings#mascot-voice`)
  // instead of toggling the preference in place, so the voice setting itself is where the
  // decision actually happens, and it needs to be easy to find on arrival.
  useEffect(() => {
    if (window.location.hash !== '#mascot-voice' || !voiceSectionRef.current) return;
    voiceSectionRef.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    setVoiceHighlight(true);
    const t = window.setTimeout(() => setVoiceHighlight(false), 2000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only meant to run once, on arrival via this specific hash
  }, []);

  const storageKb = useMemo(() => (storageSizeBytes() / 1024).toFixed(1), []);

  function exportData() {
    const data = collectAllData();
    const now = new Date();
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `allrounder-helper-backup-${localDate}.json`);
    showToast('Data exported');
  }

  function importData(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_SIZE) {
      showToast('That file is too large to be a backup', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(reader.result as string) as Record<string, unknown>;
      } catch {
        showToast('Could not read this backup file', 'error');
        return;
      }
      const entries = Object.entries(parsed).filter(([key]) => key.startsWith(AR_KEY_PREFIX));
      if (entries.length === 0) {
        showToast('This file doesn\'t contain any recognizable backup data', 'error');
        return;
      }
      const previousValues = new Map<string, string | null>();
      try {
        for (const [key, value] of entries) {
          previousValues.set(key, localStorage.getItem(key));
          const raw = key === 'ar-theme' && typeof value === 'string' ? value : JSON.stringify(value);
          localStorage.setItem(key, raw);
        }
        window.dispatchEvent(new Event('ar-attendance-tracker-updated'));
        showToast('Data imported — reload to see changes');
      } catch {
        // Roll back any keys already written in this import to avoid a half-applied backup.
        for (const [key, prev] of previousValues) {
          try {
            if (prev === null) localStorage.removeItem(key);
            else localStorage.setItem(key, prev);
          } catch {
            // Best-effort rollback.
          }
        }
        showToast('Could not import this backup — your data was not changed', 'error');
      }
    };
    reader.readAsText(file);
  }

  function resetAll() {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(AR_KEY_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
    showToast('All local data cleared');
    setConfirmReset(false);
    setTimeout(() => window.location.reload(), 800);
  }

  return (
    <div className="noise-bg min-h-[70vh]">
      <Seo title="Settings" description="Appearance, accessibility, and data management settings for ALLROUNDER HELPER." path="/settings" noindex />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-4 pb-4 sm:pt-6 sm:pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl gradient-brand text-white">
            <SettingsIcon size={20} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold">Settings</h1>
            <p className="text-navy-500 dark:text-ink-400 text-sm">Appearance, accessibility, and your local data.</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 sm:px-6 pb-6 sm:pb-10 space-y-4">
        <Card>
          <h2 className="font-semibold mb-4">Profile</h2>
          <label className="block">
            <span className="text-sm font-medium text-navy-700 dark:text-ink-300 mb-2 block">Your name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Alex"
              maxLength={40}
              className="w-full rounded-lg border border-navy-200 dark:border-white/10 bg-white dark:bg-navy-900/60 px-3.5 py-2 text-sm text-navy-900 dark:text-ink-100 placeholder:text-navy-400 dark:placeholder:text-ink-500 focus:border-electric-500 focus:outline-none transition-colors"
            />
            <span className="text-xs text-navy-400 dark:text-ink-500 mt-1.5 block">Used to personalize greetings, like on the AI Assistant page. Stored only on this device.</span>
          </label>
        </Card>

        <Card>
          <h2 className="font-semibold mb-4">Appearance</h2>
          <div className="space-y-5">
            <div>
              <p className="text-sm font-medium text-navy-700 dark:text-ink-300 mb-2">Theme</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setTheme('light')} aria-pressed={theme === 'light'} className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${theme === 'light' ? 'border-electric-500 bg-electric-500/10 text-electric-500' : 'border-navy-200 dark:border-white/10 text-navy-500 dark:text-ink-400'}`}>
                  <Sun size={14} /> Light
                </button>
                <button onClick={() => setTheme('dark')} aria-pressed={theme === 'dark'} className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${theme === 'dark' ? 'border-electric-500 bg-electric-500/10 text-electric-500' : 'border-navy-200 dark:border-white/10 text-navy-500 dark:text-ink-400'}`}>
                  <Moon size={14} /> Dark
                </button>
                <button onClick={() => setTheme('system')} aria-pressed={theme === 'system'} className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${theme === 'system' ? 'border-electric-500 bg-electric-500/10 text-electric-500' : 'border-navy-200 dark:border-white/10 text-navy-500 dark:text-ink-400'}`}>
                  <Monitor size={14} /> System
                </button>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-navy-700 dark:text-ink-300 mb-2">Accent color</p>
              <div className="flex gap-2">
                {(Object.keys(ACCENT_HEX) as AccentColor[]).map((a) => (
                  <button
                    key={a}
                    onClick={() => setAccent(a)}
                    aria-label={`${a} accent`}
                    aria-pressed={accent === a}
                    className={`h-9 w-9 rounded-full border-2 transition-all ${accent === a ? 'border-navy-900 dark:border-white scale-110' : 'border-transparent'}`}
                    style={{ background: `linear-gradient(135deg, ${ACCENT_HEX[a].from}, ${ACCENT_HEX[a].to})` }}
                  />
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between">
              <span className="text-sm font-medium text-navy-700 dark:text-ink-300">Reduce animations</span>
              <input type="checkbox" checked={reduceMotion} onChange={(e) => setReduceMotion(e.target.checked)} className="h-4 w-4 accent-electric-500" />
            </label>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-semibold flex items-center gap-1.5"><Bell size={15} /> Notifications</h2>
            <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
              notifPermission === 'granted'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : notifPermission === 'denied'
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : 'bg-navy-100 dark:bg-white/10 text-navy-500 dark:text-ink-400'
            }`}>
              {notifPermission === 'granted' ? 'Enabled' : notifPermission === 'denied' ? 'Blocked' : notifPermission === 'unsupported' ? 'Unsupported' : 'Not enabled'}
            </span>
          </div>
          <div className="space-y-4">
            <p className="text-xs text-navy-500 dark:text-ink-400">
              {detectAndroidNativeApp().isNativeApp ? 'Native Android alerts delivered directly to your notification tray for exam countdowns, class attendance, calendar events, and focus sessions.' : 'System-tray alerts for exam countdowns, class attendance, calendar events, and focus sessions.'}
            </p>
            {notifPermission === 'unsupported' && (
              <p className="rounded-xl bg-electric-500/10 px-3 py-2 text-xs text-navy-600 dark:text-ink-300">
                On iPhone or iPad (iOS 16.4 or later), tap Share, then Add to Home Screen, and open the app from that icon to enable notifications.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                <Button
                  size="sm"
                  onClick={async () => {
                    const res = await requestNotificationPermission();
                    setNotifPermission(res);
                    setNotifPrefs(loadNotificationPrefs());
                    if (res === 'granted') showToast('Notifications enabled');
                    else if (res === 'denied') showToast('Notifications blocked in browser settings', 'error');
                  }}
                >
                  Enable notifications
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={notifPermission !== 'granted'}
                onClick={async () => {
                  const sent = await sendTestNotification();
                  showToast(sent ? 'Test notification sent to your tray' : 'Could not deliver notification', sent ? 'success' : 'error');
                }}
              >
                Send test notification
              </Button>
            </div>
            {notifPermission === 'granted' && (
              <div className="space-y-2.5 pt-2 border-t border-navy-100 dark:border-white/10">
                {([
                  ['exams', 'Exam countdown reminders'],
                  ['calendar', 'Calendar event alerts'],
                  ['focus', 'Focus Mode session completion'],
                ] as [NotificationCategory, string][]).map(([cat, label]) => (
                  <label key={cat} className="flex items-center justify-between">
                    <span className="text-sm font-medium text-navy-700 dark:text-ink-300">{label}</span>
                    <input
                      type="checkbox"
                      checked={notifPrefs.categories[cat]}
                      onChange={(e) => {
                        const next = updateNotificationPrefs((prev) => ({
                          ...prev,
                          categories: { ...prev.categories, [cat]: e.target.checked },
                        }));
                        setNotifPrefs(next);
                      }}
                      className="h-4 w-4 accent-electric-500"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold mb-4 flex items-center gap-1.5"><Volume2 size={15} /> Sound &amp; effects</h2>
          <div className="space-y-4">
            <label className="flex items-center justify-between">
              <span className="text-sm font-medium text-navy-700 dark:text-ink-300">Sound effects</span>
              <input type="checkbox" checked={uiSoundEnabled} onChange={(e) => setUiSoundEnabled(e.target.checked)} className="h-4 w-4 accent-electric-500" />
            </label>
            {voiceSupported && (
              <div
                id="mascot-voice"
                ref={voiceSectionRef}
                className={`-mx-2 px-2 py-1 rounded-xl transition-colors duration-500 ${voiceHighlight ? 'bg-electric-500/10' : ''}`}
              >
                <label className="flex items-center justify-between">
                  <span className="text-sm font-medium text-navy-700 dark:text-ink-300">Mascot voice</span>
                  <input
                    type="checkbox"
                    checked={voiceEnabled}
                    onChange={(e) => {
                      setVoiceEnabled(e.target.checked);
                      // `speak` closes over the OLD voiceEnabled for this render, so without
                      // assumeEnabled the sample never played when switching voice on here.
                      if (e.target.checked) speak("Hey! That's what I sound like.", { assumeEnabled: true });
                    }}
                    className="h-4 w-4 accent-electric-500"
                  />
                </label>
                <div className="flex items-center justify-between mt-2">
                  <p className="text-xs text-navy-400 dark:text-ink-500 pr-3">
                    Lets the homepage mascot speak its greetings aloud, using your browser's built-in voice. Text greetings always show either way.
                  </p>
                  <Button size="sm" variant="outline" disabled={!voiceEnabled} onClick={() => speak("Hey! That's what I sound like.")} className="shrink-0">
                    Test voice
                  </Button>
                </div>
              </div>
            )}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-navy-700 dark:text-ink-300">Volume</span>
                <Button size="sm" variant="outline" disabled={!uiSoundEnabled} onClick={() => playUiSound('success', uiSoundVolume)}>Test sound</Button>
              </div>
              <input
                type="range" min={0} max={1} step={0.05}
                value={uiSoundVolume}
                disabled={!uiSoundEnabled}
                onChange={(e) => setUiSoundVolume(Number(e.target.value))}
                className="w-full accent-electric-500 disabled:opacity-50"
                aria-label="Sound effects volume"
              />
            </div>
            <p className="text-xs text-navy-400 dark:text-ink-500">
              Plays a short tone for success and error notifications across the app. This is separate from the Pomodoro Timer's and Focus Mode's own alarm/completion sound settings on those pages.
            </p>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold mb-4 flex items-center gap-1.5"><Globe size={15} /> Language</h2>
          <SoftCard>
            <p className="text-sm text-navy-600 dark:text-ink-300">English (default)</p>
            <p className="text-xs text-navy-400 dark:text-ink-500 mt-1">Additional languages are planned — this selector is reserved for that release.</p>
          </SoftCard>
        </Card>

        <Card>
          <h2 className="font-semibold mb-4 flex items-center gap-1.5"><HelpCircle size={15} /> Help</h2>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-navy-700 dark:text-ink-300">App tour</p>
              <p className="text-xs text-navy-400 dark:text-ink-500 mt-1">A quick slideshow of the main tools and where to find them.</p>
            </div>
            <Button size="sm" variant="outline" icon={<Compass size={14} />} onClick={openOnboardingTour} className="shrink-0">
              Show app tour
            </Button>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold mb-4 flex items-center gap-1.5"><Database size={15} /> Data management</h2>
          <p className="text-sm text-navy-500 dark:text-ink-400 mb-4">
            Everything you've entered — tasks, notes, goals, saved colors, and more — lives only in this browser. Roughly <span className="font-medium">{storageKb} KB</span> is currently stored.
          </p>
          <div className="flex flex-wrap gap-2 mb-4">
            <Button size="sm" icon={<Download size={14} />} onClick={exportData}>Export all data</Button>
            <Button size="sm" variant="outline" icon={<Upload size={14} />} onClick={() => fileInputRef.current?.click()}>Import backup</Button>
            <input ref={fileInputRef} type="file" accept="application/json" tabIndex={-1} className="sr-only" onChange={(e) => { importData(e.target.files); e.target.value = ''; }} />
          </div>

          {!confirmReset ? (
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => setConfirmReset(true)}>Reset application data</Button>
          ) : (
            <SoftCard className="flex items-center justify-between gap-3">
              <p className="text-sm text-red-500">Permanently delete all locally stored data? This can't be undone.</p>
              <div className="flex gap-2 shrink-0">
                <HoldToConfirmButton label="Hold to delete all" holdingLabel="Deleting…" onConfirm={resetAll} />
                <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button>
              </div>
            </SoftCard>
          )}
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-sm">More from ALLROUNDER</h2>
              <p className="text-xs text-navy-500 dark:text-ink-400 mt-0.5">
                Explore our sister apps or share ALLROUNDER HELPER with classmates.
              </p>
            </div>
            <Button
              size="sm"
              icon={<Share2 size={14} />}
              onClick={async () => {
                const shareData = {
                  title: 'ALLROUNDER HELPER — Ad-Free Student PDF Reader & Study Toolkit',
                  text: 'Read study PDFs edge-to-edge without ads, get AI PDF summaries, exam countdowns & CGPA calculator — 100% free:',
                  url: 'https://allrounderhelper.vercel.app',
                };
                if (typeof navigator !== 'undefined' && navigator.share) {
                  try {
                    await navigator.share(shareData);
                    return;
                  } catch {
                    // user cancelled
                  }
                }
                try {
                  await copyToClipboard(`${shareData.text} ${shareData.url}`);
                  showToast('Share link copied — paste it in WhatsApp!');
                } catch {
                  showToast('Copy https://allrounderhelper.vercel.app to share');
                }
              }}
            >
              Share App
            </Button>
          </div>
          <div className="mt-3 grid sm:grid-cols-2 gap-3 pt-3 border-t border-navy-100 dark:border-white/10">
            <a
              href="https://allroundercalculator.pages.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-xl border border-navy-100 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] p-3.5 hover:border-[#168cff] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/icons/allrounder-calculator-logo.png"
                  alt="ALLROUNDER CALCULATOR logo"
                  className="h-9 w-9 rounded-lg object-cover shrink-0"
                  loading="lazy"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-navy-900 dark:text-ink-100 truncate">ALLROUNDER CALCULATOR</p>
                  <p className="text-[11px] text-navy-500 dark:text-ink-400 truncate">Professional calculators for students &amp; daily use</p>
                </div>
              </div>
              <span className="text-xs text-navy-400 shrink-0">↗</span>
            </a>
            <a
              href="https://artisticaura001.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-xl border border-navy-100 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] p-3.5 hover:border-[#168cff] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/icons/artistic-aura-logo.jpg"
                  alt="ARTISTIC AURA logo"
                  className="h-9 w-9 rounded-lg object-cover shrink-0"
                  loading="lazy"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-navy-900 dark:text-ink-100 truncate">ARTISTIC AURA</p>
                  <p className="text-[11px] text-navy-500 dark:text-ink-400 truncate">Creative design portfolio &amp; digital artwork</p>
                </div>
              </div>
              <span className="text-xs text-navy-400 shrink-0">↗</span>
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}
