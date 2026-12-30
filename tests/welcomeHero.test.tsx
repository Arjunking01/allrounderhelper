import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitForElementToBeRemoved } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
import { WelcomeBackCard } from '@/components/WelcomeBackCard';
import { usePreferencesStore } from '@/lib/store/preferences';
import { __recomputeFirstVisitSeenForTests } from '@/lib/store/firstVisitSeen';

// Real mounts of the shipped hero (FirstVisitWelcomeCard) with its real hooks and the real
// preferences store. NOT covered here (jsdom has no layout engine and no audio): sizing,
// the speech bubble's geometry, screenshots at real viewport widths, and actual sound. Those
// were exercised separately in a real Chromium harness — see TEST_REPORT.md.

const SPEECH_DELAY = 700; // > SPEAK_DELAY_MS (600) in FirstVisitWelcomeCard

// Phase 1.8: the mascot hero no longer waits on this flag at all (see firstVisitSeen.ts) — the
// old app tour is purely manual now, so there's no automatic tour state left to "clear" before
// the hero can show. Left in place, and left in this file's many call sites, purely so this
// change doesn't require touching every test below: setting it is now a harmless no-op as far
// as hero visibility is concerned.
function tourClear() {
  window.localStorage.setItem('ar-onboarding-seen', 'true');
}

function renderHero(strict = false) {
  const ui = (
    <MemoryRouter initialEntries={['/']}>
      <FirstVisitWelcomeCard />
    </MemoryRouter>
  );
  return render(strict ? <React.StrictMode>{ui}</React.StrictMode> : ui);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('hero content (first visit)', () => {
  it('shows the mascot, bold greeting, bubble message, supporting line, primary and skip actions', () => {
    tourClear();
    renderHero();
    const region = screen.getByRole('region', { name: 'Welcome' });
    expect(region).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Hey! Welcome to ALLROUNDER HELPER.' })).toBeInTheDocument();
    expect(screen.getByText(/I'm your study and productivity companion/)).toBeInTheDocument();
    expect(screen.getByText('Your tools, your plans, and your ideas — all in one place.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Let's get started" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'ALLROUNDER HELPER mascot waving hello' })).toBeInTheDocument();
  });

  it('is a plain in-flow region — not a dialog, not modal (no focus trap on the homepage)', () => {
    tourClear();
    renderHero();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('[aria-modal]')).toBeNull();
  });

  it('personalises the greeting from the existing display name and never re-asks for it', () => {
    tourClear();
    renderHero();
    expect(screen.getByPlaceholderText('What should I call you? (optional)')).toBeInTheDocument(); // none known yet
    act(() => usePreferencesStore.setState({ displayName: 'Arjun' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Hey, Arjun! Welcome to ALLROUNDER HELPER.' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('What should I call you? (optional)')).not.toBeInTheDocument();
  });

  it('a long (40 char) name is rendered whole — truncation is the store\'s job, not the hero\'s', () => {
    tourClear();
    renderHero();
    const long = 'A'.repeat(40);
    act(() => usePreferencesStore.setState({ displayName: long }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(`Hey, ${long}!`);
  });
});

describe('dismissal', () => {
  it('Skip for now: dismisses, saves NO name, persists the seen flag, and stays gone after a reload', async () => {
    tourClear();
    const { unmount } = renderHero();
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitForElementToBeRemoved(() => screen.queryByRole('region', { name: 'Welcome' }));
    expect(usePreferencesStore.getState().displayName).toBe('');
    expect(window.localStorage.getItem('ar-home-welcome-seen')).toBe('true');

    unmount(); // a reload = a full teardown, then a fresh mount against the same storage
    renderHero();
    expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument();
  });

  it('Let\'s get started with a typed name saves it (trimmed) to the existing preferences store', async () => {
    tourClear();
    renderHero();
    fireEvent.change(screen.getByPlaceholderText('What should I call you? (optional)'), { target: { value: '  Arjun  ' } });
    fireEvent.click(screen.getByRole('button', { name: "Let's get started" }));
    await waitForElementToBeRemoved(() => screen.queryByRole('region', { name: 'Welcome' }));
    expect(usePreferencesStore.getState().displayName).toBe('Arjun');
    expect(window.localStorage.getItem('ar-home-welcome-seen')).toBe('true');
  });

  it('Let\'s get started with the name left empty just continues — no name is invented', async () => {
    tourClear();
    renderHero();
    fireEvent.click(screen.getByRole('button', { name: "Let's get started" }));
    await waitForElementToBeRemoved(() => screen.queryByRole('region', { name: 'Welcome' }));
    expect(usePreferencesStore.getState().displayName).toBe('');
  });

  it('submitting the name field with Enter (a form submit) behaves like the primary button', async () => {
    tourClear();
    renderHero();
    const input = screen.getByPlaceholderText('What should I call you? (optional)');
    fireEvent.change(input, { target: { value: 'Asha' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    await waitForElementToBeRemoved(() => screen.queryByRole('region', { name: 'Welcome' }));
    expect(usePreferencesStore.getState().displayName).toBe('Asha');
  });
});

describe('mutual exclusion with the welcome-back card', () => {
  const SEVEN_HOURS = 7 * 60 * 60 * 1000;

  function renderBoth() {
    return render(
      <MemoryRouter initialEntries={['/']}>
        <FirstVisitWelcomeCard />
        <WelcomeBackCard />
      </MemoryRouter>
    );
  }

  it('genuine return visit (existing usage, last visit 7h ago): only the welcome-back card appears', () => {
    tourClear();
    // useLocalStorage's readValue() always JSON.parse()s what it reads, because the app itself
    // always JSON.stringify()s what it writes (see useLocalStorage.ts's write effect). A raw,
    // unquoted ISO string here is not valid JSON, so JSON.parse() throws, readValue() silently
    // falls back to '' (the "never visited" sentinel), and useWelcomeBack() never detects a
    // return visit. Seeding storage through the same contract production uses is what actually
    // exercises the returning-user path.
    window.localStorage.setItem('ar-last-visit', JSON.stringify(new Date(Date.now() - SEVEN_HOURS).toISOString()));
    __recomputeFirstVisitSeenForTests();
    renderBoth();
    expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Welcome back/);
  });

  it('brand-new visit: only the hero appears (a first visit is never a "return")', () => {
    tourClear();
    renderBoth();
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
    expect(screen.queryByText(/Welcome back/)).not.toBeInTheDocument();
  });
});

describe('voice', () => {
  it('speaks the greeting once, shortly after the hero appears — never synchronously on mount', () => {
    vi.useFakeTimers();
    tourClear();
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero();
    expect(speak).not.toHaveBeenCalled();
    advance(SPEECH_DELAY);
    expect(speak).toHaveBeenCalledTimes(1);
    const utterance = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    // Spoken as an ordinary word ("Allrounder Helper"), not capitals an engine may spell out.
    expect(utterance.text).toMatch(/^Hey! Welcome to Allrounder Helper\. I'm your study and productivity companion/);
    advance(5000);
    expect(speak).toHaveBeenCalledTimes(1); // and no repeat
  });

  it('uses the name in the spoken greeting when one is known', () => {
    vi.useFakeTimers();
    tourClear();
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero();
    act(() => usePreferencesStore.setState({ displayName: 'Arjun' }));
    advance(SPEECH_DELAY);
    expect((speak.mock.calls[0][0] as SpeechSynthesisUtterance).text).toMatch(/^Hey, Arjun! Welcome to Allrounder Helper\./);
  });

  it('voice disabled: no automatic speech, text still visible, switch reads off, Replay unavailable', () => {
    vi.useFakeTimers();
    tourClear();
    usePreferencesStore.setState({ voiceEnabled: false });
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero();
    advance(SPEECH_DELAY * 3);
    expect(speak).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Voice' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('button', { name: 'Replay' })).toBeDisabled();
  });

  it('voice enabled: the switch reads on and Replay is available', () => {
    tourClear();
    renderHero();
    expect(screen.getByRole('switch', { name: 'Voice' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Replay' })).toBeEnabled();
  });

  it('Replay speaks the greeting again on a user click', () => {
    vi.useFakeTimers();
    tourClear();
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero();
    advance(SPEECH_DELAY);
    // The fake synth starts instantly, so the button is now "Stop"; end it to get Replay back.
    const first = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    act(() => first.onend?.call(first, {} as SpeechSynthesisEvent));
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(speak).toHaveBeenCalledTimes(2);
  });

  it('Voice/Replay tapped inside the first 600ms: the delayed automatic greeting does not stack on top', () => {
    vi.useFakeTimers();
    tourClear();
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero();
    advance(200); // before the automatic attempt
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(speak).toHaveBeenCalledTimes(1);
    advance(SPEECH_DELAY * 3);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('switching voice on from the hero speaks immediately (once) and persists the preference', () => {
    vi.useFakeTimers();
    tourClear();
    usePreferencesStore.setState({ voiceEnabled: false });
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero();
    fireEvent.click(screen.getByRole('switch', { name: 'Voice' }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(usePreferencesStore.getState().voiceEnabled).toBe(true);
    advance(SPEECH_DELAY * 3);
    expect(speak).toHaveBeenCalledTimes(1); // the automatic attempt must not stack a second greeting on top
  });

  it('switching voice off cancels speech and persists the preference', () => {
    tourClear();
    renderHero();
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    fireEvent.click(screen.getByRole('switch', { name: 'Voice' }));
    expect(cancel).toHaveBeenCalled();
    expect(usePreferencesStore.getState().voiceEnabled).toBe(false);
  });

  it('cancels speech when the visitor skips', () => {
    vi.useFakeTimers();
    tourClear();
    renderHero();
    advance(SPEECH_DELAY);
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(cancel).toHaveBeenCalled();
  });

  it('cancels speech when the hero unmounts (navigating away)', () => {
    vi.useFakeTimers();
    tourClear();
    const { unmount } = renderHero();
    advance(SPEECH_DELAY);
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    unmount();
    expect(cancel).toHaveBeenCalled();
  });

  it('autoplay blocked: shows a status hint, keeps the text, does not retry, and Replay still works', () => {
    vi.useFakeTimers();
    tourClear();
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero();
    advance(SPEECH_DELAY);
    const utterance = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    act(() => utterance.onerror?.call(utterance, { error: 'not-allowed' } as SpeechSynthesisErrorEvent));
    expect(screen.getByRole('status')).toHaveTextContent(/browser blocked the audio/i);
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    advance(5000);
    expect(speak).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(speak).toHaveBeenCalledTimes(2);
  });

  it('SpeechSynthesis unsupported: no crash, no voice controls, the text welcome is fully usable', () => {
    tourClear();
    const descriptor = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
    // @ts-expect-error — test-only: simulating a browser with no SpeechSynthesis at all
    delete window.speechSynthesis;
    try {
      expect(() => renderHero()).not.toThrow();
      expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
      expect(screen.queryByRole('switch')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Replay' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: "Let's get started" })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Skip for now' })).toBeEnabled();
    } finally {
      if (descriptor) Object.defineProperty(window, 'speechSynthesis', descriptor);
    }
  });

  it('React StrictMode: exactly one automatic greeting', () => {
    vi.useFakeTimers();
    tourClear();
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    renderHero(true);
    advance(SPEECH_DELAY * 3);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('leaving "/" and coming back without dismissing does not repeat the greeting (same tab session)', () => {
    vi.useFakeTimers();
    tourClear();
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<><FirstVisitWelcomeCard /><Link to="/elsewhere">go</Link></>} />
          <Route path="/elsewhere" element={<Link to="/">back</Link>} />
        </Routes>
      </MemoryRouter>
    );
    advance(SPEECH_DELAY);
    expect(speak).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('link', { name: 'go' })); // hero unmounts
    fireEvent.click(screen.getByRole('link', { name: 'back' })); // hero mounts fresh; still undismissed
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument(); // text is still offered...
    advance(SPEECH_DELAY * 3);
    expect(speak).toHaveBeenCalledTimes(1); // ...but it does not talk again by itself
  });
});

describe('reduced motion', () => {
  it('app "reduce motion" preference: the hero is fully visible immediately (no hidden initial frame)', () => {
    tourClear();
    usePreferencesStore.setState({ reduceMotion: true });
    renderHero();
    const region = screen.getByRole('region', { name: 'Welcome' });
    expect(region).not.toHaveStyle({ opacity: '0' });
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
  });

  it('OS-level prefers-reduced-motion is honoured the same way', () => {
    tourClear();
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    try {
      renderHero();
      expect(screen.getByRole('region', { name: 'Welcome' })).not.toHaveStyle({ opacity: '0' });
    } finally {
      window.matchMedia = original;
    }
  });
});
