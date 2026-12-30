import { useCallback, useEffect, useRef, useState } from 'react';
import { usePreferencesStore } from '@/lib/store/preferences';

const QUALITY_HINTS = ['natural', 'neural', 'online', 'enhanced', 'premium'];

// Natural-sounding male English voice identifiers across Android Chrome, Windows Edge,
// macOS, and iOS. Used only as a tie-breaking / quality preference so Flame sounds calm,
// natural, and distinctly male whenever the platform ships a male English voice.
const MALE_VOICE_HINTS = [
  'male',
  'guy',
  'ryan',
  'daniel',
  'arthur',
  'prabhat',
  'ravi',
  'andrew',
  'christopher',
  'eric',
  'david',
  'mark',
  'alex',
  'aaron',
  'oliver',
  'george',
  'james',
  'thomas',
  'liam',
  'william',
  'matthew',
  'brian',
];

const FEMALE_VOICE_HINTS = [
  'female',
  'samantha',
  'zira',
  'aria',
  'jenny',
  'neerja',
  'sara',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'fiona',
  'ava',
  'allison',
  'susan',
  'heera',
  'kalpana',
  'sonia',
  'libby',
];

/** Normalises a BCP-47-ish tag: lower-case, `_` -> `-`. */
function normaliseLang(lang: string): string {
  return lang.toLowerCase().replace('_', '-');
}

function hasWordHint(name: string, hints: string[]): boolean {
  return hints.some((hint) => new RegExp(`\\b${hint}\\b`, 'i').test(name));
}

/** Higher is better; -1 means "never pick" (not English). Exported for unit tests. */
export function scoreVoice(voice: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'default'>, preferredLang?: string): number {
  const lang = normaliseLang(voice.lang || '');
  if (!lang.startsWith('en')) return -1;
  const name = (voice.name || '').toLowerCase();
  let score = 1;
  if (preferredLang && lang === preferredLang) score += 3; // e.g. the visitor's own en-IN / en-GB
  if (QUALITY_HINTS.some((hint) => name.includes(hint))) score += 4;
  if (name.includes('google')) score += 2; // Chrome/Android's higher-quality bundled voices
  if (hasWordHint(name, MALE_VOICE_HINTS)) score += 3;
  else if (hasWordHint(name, FEMALE_VOICE_HINTS)) score -= 1;
  if (voice.default) score += 1;
  return score;
}

/**
 * Picks the best available natural male English voice, or null when no English voice is
 * installed (callers then leave `utterance.voice` unset and set `utterance.lang` instead).
 * Exported for unit tests.
 */
export function pickVoice(voices: SpeechSynthesisVoice[], preferredLang?: string): SpeechSynthesisVoice | null {
  const preferred = preferredLang ? normaliseLang(preferredLang) : undefined;
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const voice of voices) {
    const score = scoreVoice(voice, preferred);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return bestScore >= 0 ? best : null;
}

function visitorEnglishLang(): string | undefined {
  if (typeof navigator === 'undefined' || !navigator.language) return undefined;
  const lang = normaliseLang(navigator.language);
  return lang.startsWith('en') ? lang : undefined;
}

export type VoiceStatus = 'idle' | 'speaking' | 'blocked' | 'unsupported';

export interface SpeakOptions {
  /** Skip the persisted-preference check. Only for the instant right after the visitor has
   *  themselves just switched voice on from a click — `voiceEnabled` in this render's closure
   *  is still the old value then. Never use this for anything automatic. */
  assumeEnabled?: boolean;
}

export interface MascotVoice {
  status: VoiceStatus;
  /** The persisted on/off preference — defaults to muted so students studying in quiet
   *  environments are never interrupted until they tap the 1-tap unmute button. */
  enabled: boolean;
  supported: boolean;
  /** Speaks the given text if voice is enabled and supported. Always cancels any
   *  already-speaking utterance first, so nothing ever stacks. */
  speak: (text: string, options?: SpeakOptions) => void;
  /** Stops speech immediately without changing the enabled preference. */
  stop: () => void;
  /** Toggles the persisted preference and returns the new value. */
  toggleEnabled: () => boolean;
}

export function useMascotVoice(): MascotVoice {
  const voiceEnabled = usePreferencesStore((s) => s.voiceEnabled);
  const setVoiceEnabled = usePreferencesStore((s) => s.setVoiceEnabled);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [status, setStatus] = useState<VoiceStatus>(supported ? 'idle' : 'unsupported');
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const activeRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!supported) return;
    function loadVoices() {
      voiceRef.current = pickVoice(window.speechSynthesis.getVoices(), visitorEnglishLang());
    }
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
  }, [supported]);

  useEffect(() => {
    if (!supported) return;
    return () => {
      if (activeRef.current) {
        activeRef.current = null;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [supported]);

  const stop = useCallback(() => {
    if (!supported) return;
    activeRef.current = null;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    setStatus('idle');
  }, [supported]);

  const speak = useCallback(
    (text: string, options?: SpeakOptions) => {
      if (!supported || !text.trim()) return;
      if (!voiceEnabled && !options?.assumeEnabled) return;
      try {
        activeRef.current = null;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const preferredLang = visitorEnglishLang();
        if (!voiceRef.current) voiceRef.current = pickVoice(window.speechSynthesis.getVoices(), preferredLang);
        if (voiceRef.current) {
          utterance.voice = voiceRef.current;
          utterance.lang = voiceRef.current.lang;
        } else {
          utterance.lang = preferredLang ?? 'en-US';
        }
        // Calm, natural male cadence — slightly lower pitch and steady pace.
        utterance.rate = 0.96;
        utterance.pitch = 0.88;
        utterance.volume = 1;
        utterance.onstart = () => {
          if (activeRef.current === utterance) setStatus('speaking');
        };
        utterance.onend = () => {
          if (activeRef.current === utterance) {
            activeRef.current = null;
            setStatus('idle');
          }
        };
        utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
          if (activeRef.current !== utterance) return;
          activeRef.current = null;
          const reason = event?.error;
          setStatus(reason === 'interrupted' || reason === 'canceled' ? 'idle' : 'blocked');
        };
        activeRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      } catch {
        activeRef.current = null;
        setStatus('blocked');
      }
    },
    [supported, voiceEnabled]
  );

  const toggleEnabled = useCallback(() => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next) stop();
    return next;
  }, [voiceEnabled, setVoiceEnabled, stop]);

  return { status, enabled: voiceEnabled, supported, speak, stop, toggleEnabled };
}
