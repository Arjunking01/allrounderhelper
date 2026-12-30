import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, RotateCcw, Sparkles, Square, Volume2, VolumeX } from 'lucide-react';
import mascotHero from '@/assets/ai-character/allrounder-ai-profile.png';
import { useFirstVisitWelcome } from '@/hooks/useFirstVisitWelcome';
import { useMascotVoice, type SpeakOptions } from '@/hooks/useMascotVoice';

/**
 * Mascot-led welcome hero for a visitor's very first homepage visit.
 *
 * It is the FIRST thing on the homepage (HomePage renders it above the regular hero) and fills
 * roughly the first screen: large mascot, a real speech bubble, a bold greeting, one primary
 * action. Phase 1 rendered this as a content-height card *below* the regular hero, with a
 * 160px mascot — which on a phone meant it was never on the first screen at all.
 *
 * Still a normal in-flow section, not a modal: no focus trap, no scroll lock, nothing hidden
 * behind it. The rest of the homepage sits directly underneath and is fully usable the
 * instant this is skipped or finished. Layout/typography live in index.css (`.welcome-hero*`).
 *
 * Uses the one existing mascot asset (src/assets/ai-character), the existing eligibility hook
 * (useFirstVisitWelcome — migration + tour gating untouched), the existing voice hook
 * (useMascotVoice) and the existing display name. Name entry is optional and skipped entirely
 * when a name is already known.
 */

/** How long after the hero appears before the greeting is attempted — lines up with the
 *  bubble's entrance so voice and text arrive together, not voice first. */
const SPEAK_DELAY_MS = 600;
/** sessionStorage flag: the greeting has already been attempted in this tab. Stops the
 *  greeting re-playing every time the visitor leaves and comes back to "/" without having
 *  dismissed the hero (the card re-mounts then, and a per-mount ref alone would reset). */
const SPOKEN_SESSION_KEY = 'ar-welcome-voice-played';
// In-memory fallback, used only where sessionStorage itself throws (strict privacy modes).
let spokenInMemory = false;

function hasGreetingBeenAttempted(): boolean {
  try {
    return window.sessionStorage.getItem(SPOKEN_SESSION_KEY) === 'true';
  } catch {
    return spokenInMemory;
  }
}

function markGreetingAttempted() {
  try {
    window.sessionStorage.setItem(SPOKEN_SESSION_KEY, 'true');
  } catch {
    spokenInMemory = true;
  }
}

export function FirstVisitWelcomeCard() {
  const { show, displayName, reduceMotion, dismiss, saveName } = useFirstVisitWelcome();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const { speak, stop, toggleEnabled, status, enabled: voiceEnabled, supported: voiceSupported } = useMascotVoice();

  const greeting = displayName ? `Hey, ${displayName}!` : 'Hey!';
  const headline = `${greeting} Welcome to ALLROUNDER HELPER.`;
  const message =
    "I'm your study and productivity companion. Whether you're planning your day, solving a doubt, or organising your work, let's make things a little easier.";
  const support = 'Your tools, your plans, and your ideas — all in one place.';
  // What is actually said aloud. "ALLROUNDER" in capitals can be spelled out letter by letter
  // by some engines, so the spoken form is the ordinary word. Visible text is unchanged.
  const spokenText = `${greeting} Welcome to Allrounder Helper. ${message}`;

  // The automatic attempt reads the latest speak/text through a ref and depends only on
  // `show`: if it depended on `speak`, toggling voice on later would re-run it and play the
  // greeting a second time on top of the explicit one the toggle already triggers.
  const latest = useRef({ speak, spokenText, voiceEnabled, voiceSupported });
  useEffect(() => {
    latest.current = { speak, spokenText, voiceEnabled, voiceSupported };
  });

  useEffect(() => {
    if (!show) return;
    // A timer (cleared on cleanup) rather than speaking synchronously in the effect: React
    // StrictMode's dev-only mount → unmount → mount then results in exactly one attempt.
    const timer = window.setTimeout(() => {
      const current = latest.current;
      if (!current.voiceSupported || !current.voiceEnabled) return; // respect the preference; text is already visible
      if (hasGreetingBeenAttempted()) return;
      markGreetingAttempted();
      // Best-effort only — if the browser's autoplay policy refuses, useMascotVoice flips to
      // 'blocked', the hint + Replay button below appear, and nothing retries by itself.
      current.speak(current.spokenText);
    }, SPEAK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [show]);

  function leave(action: () => void) {
    stop(); // never keep talking over the homepage after the visitor has moved on
    action();
    // The focused button is about to unmount; hand focus to the page content instead of
    // dropping it to <body> (RootLayout's #main-content is a programmatic focus target).
    window.setTimeout(() => document.getElementById('main-content')?.focus({ preventScroll: true }), 0);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    leave(() => saveName(name));
  }

  // Every explicit greeting also records "already attempted", so the delayed automatic one can
  // never fire on top of it (e.g. the visitor taps Voice or Replay within the first 600ms).
  function playGreeting(options?: SpeakOptions) {
    markGreetingAttempted();
    speak(spokenText, options);
  }

  function handleToggleVoice() {
    const next = toggleEnabled();
    // Switching voice ON is a genuine click, so playback is very likely allowed right now.
    if (next) playGreeting({ assumeEnabled: true });
  }

  const speaking = status === 'speaking';
  const motionProps = (delay: number, from: Record<string, number>) => ({
    initial: reduceMotion ? false : { opacity: 0, ...from },
    animate: { opacity: 1, x: 0, y: 0, scale: 1 },
    transition: { duration: 0.4, ease: 'easeOut' as const, delay: reduceMotion ? 0 : delay },
  });

  return (
    <AnimatePresence>
      {show && (
        <motion.section
          role="region"
          aria-label="Welcome"
          className="welcome-hero"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          <div className="welcome-hero__inner">
            <motion.div className="welcome-hero__bubble" {...motionProps(0.3, { y: 10 })}>
              <h2 className="welcome-hero__title">{headline}</h2>
              <p className="welcome-hero__message">{message}</p>
              <p className="welcome-hero__support">{support}</p>
            </motion.div>

            <motion.div className="welcome-hero__mascot" {...motionProps(0.1, { scale: 0.92 })}>
              {/* The mascot is the one existing character asset, shown whole (object-contain,
                  never cropped, never stretched) inside a square frame. Width/height are the file's
                  real 512x512 so layout is reserved before it loads. */}
              <div className="welcome-hero__frame">
                <img
                  src={mascotHero}
                  alt="ALLROUNDER HELPER mascot waving hello"
                  width={512}
                  height={512}
                  decoding="async"
                  fetchPriority="high"
                  className="welcome-hero__img"
                />
              </div>
            </motion.div>

            <motion.div className="welcome-hero__actions" {...motionProps(0.5, { y: 8 })}>
              <form onSubmit={handleSubmit} className="welcome-hero__form">
                {!displayName && (
                  <label className="welcome-hero__namefield">
                    <span className="sr-only">What should I call you? (optional)</span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="What should I call you? (optional)"
                      maxLength={40}
                      autoComplete="off"
                      enterKeyHint="go"
                      className="welcome-hero__input"
                    />
                  </label>
                )}
                <button type="submit" className="welcome-hero__cta">
                  Let&apos;s get started
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </form>

              <div className="welcome-hero__secondary">
                <button type="button" className="welcome-hero__chip" onClick={() => leave(dismiss)}>
                  Skip for now
                </button>

                <button
                  type="button"
                  className="welcome-hero__chip"
                  onClick={() => navigate('/ai-assistant')}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  Ask AI
                </button>

                {voiceSupported && (
                  <>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={voiceEnabled}
                      title={voiceEnabled ? 'Turn mascot voice off' : 'Turn mascot voice on'}
                      className="welcome-hero__chip"
                      data-on={voiceEnabled}
                      onClick={handleToggleVoice}
                    >
                      {voiceEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
                      Voice
                      <span aria-hidden="true" className="welcome-hero__state">{voiceEnabled ? 'on' : 'off'}</span>
                    </button>

                    <button
                      type="button"
                      className="welcome-hero__chip"
                      disabled={!voiceEnabled}
                      title={voiceEnabled ? undefined : 'Turn voice on to hear the greeting'}
                      onClick={() => (speaking ? stop() : playGreeting())}
                    >
                      {speaking ? <Square size={14} aria-hidden="true" /> : <RotateCcw size={14} aria-hidden="true" />}
                      {speaking ? 'Stop' : 'Replay'}
                    </button>
                  </>
                )}
              </div>

              {voiceSupported && status === 'blocked' && (
                <p role="status" className="welcome-hero__hint">
                  Your browser blocked the audio. Tap Replay to hear the greeting.
                </p>
              )}
              {!displayName && (
                <p className="welcome-hero__hint">Optional — stored only on this device. You can change it later in Settings.</p>
              )}
            </motion.div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
