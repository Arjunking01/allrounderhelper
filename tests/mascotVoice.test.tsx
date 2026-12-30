import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { pickVoice, scoreVoice, useMascotVoice } from '@/hooks/useMascotVoice';
import { usePreferencesStore } from '@/lib/store/preferences';

// Logic tests for the mascot voice hook against tests/setup.ts's FAKE SpeechSynthesis. They
// prove the hook's own call sequence and decisions (voice ranking, gating, stale-event
// handling, cleanup) — not real audio, and not any particular OS's voice list.

type FakeVoice = { name: string; lang: string; default?: boolean };
const v = (name: string, lang: string, isDefault = false) => ({ name, lang, default: isDefault }) as SpeechSynthesisVoice;

type FakeSynth = SpeechSynthesis & { __setVoices: (voices: FakeVoice[]) => void };
const synth = () => window.speechSynthesis as FakeSynth;

afterEach(() => {
  synth().__setVoices([]);
  usePreferencesStore.setState({ voiceEnabled: false });
});

describe('pickVoice / scoreVoice', () => {
  it('returns null for an empty list', () => {
    expect(pickVoice([])).toBeNull();
  });

  it('never picks a non-English voice (platform default is better than a wrong-language voice)', () => {
    expect(pickVoice([v('Google हिन्दी', 'hi-IN'), v('Amélie', 'fr-CA')])).toBeNull();
    expect(scoreVoice({ name: 'Amélie', lang: 'fr-CA', default: false })).toBe(-1);
  });

  it('prefers voices the platform labels natural/neural/online/enhanced/premium', () => {
    const plain = v('Samantha', 'en-US', true);
    const natural = v('Microsoft Aria Online (Natural)', 'en-US');
    expect(pickVoice([plain, natural])).toBe(natural);
  });

  it("prefers the visitor's own English variant when quality is otherwise equal", () => {
    const us = v('Voice A', 'en-US');
    const gb = v('Voice B', 'en_GB'); // some Android engines use an underscore
    expect(pickVoice([us, gb], 'en-gb')).toBe(gb);
  });

  it('prefers natural male English voices when quality is otherwise equal', () => {
    const david = v('Microsoft David', 'en-US');
    const zira = v('Microsoft Zira', 'en-US');
    expect(pickVoice([zira, david])).toBe(david);
    expect(pickVoice([david, zira])).toBe(david);
  });
});

describe('useMascotVoice', () => {
  it('speaks with moderate pace and natural male pitch, cancelling anything already queued first', () => {
    usePreferencesStore.setState({ voiceEnabled: true });
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    const { result } = renderHook(() => useMascotVoice());
    act(() => result.current.speak('Hello there'));
    const utterance = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    expect(utterance.text).toBe('Hello there');
    expect(utterance.rate).toBe(0.96);
    expect(utterance.pitch).toBe(0.88);
    expect(cancel).toHaveBeenCalled();
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(speak.mock.invocationCallOrder[0]);
  });

  it('does not speak when the saved preference is off', () => {
    usePreferencesStore.setState({ voiceEnabled: false });
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const { result } = renderHook(() => useMascotVoice());
    act(() => result.current.speak('Hello'));
    expect(speak).not.toHaveBeenCalled();
    expect(result.current.enabled).toBe(false);
  });

  it('assumeEnabled lets a click that just switched voice on speak despite the stale closure', () => {
    usePreferencesStore.setState({ voiceEnabled: false });
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const { result } = renderHook(() => useMascotVoice());
    act(() => result.current.speak('Hello', { assumeEnabled: true }));
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('ignores empty text', () => {
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const { result } = renderHook(() => useMascotVoice());
    act(() => result.current.speak('   '));
    expect(speak).not.toHaveBeenCalled();
  });

  it('uses voices that only arrive later via voiceschanged', () => {
    usePreferencesStore.setState({ voiceEnabled: true });
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const { result } = renderHook(() => useMascotVoice());
    // Nothing installed yet at mount...
    act(() => synth().__setVoices([{ name: 'Microsoft Jenny Online (Natural)', lang: 'en-US' }]));
    act(() => result.current.speak('Hello'));
    const utterance = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    expect((utterance.voice as FakeVoice | null)?.name).toBe('Microsoft Jenny Online (Natural)');
  });

  it("leaves the voice unset (platform default) and sets a lang when no English voice exists", () => {
    usePreferencesStore.setState({ voiceEnabled: true });
    synth().__setVoices([{ name: 'Amélie', lang: 'fr-CA' }]);
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const { result } = renderHook(() => useMascotVoice());
    act(() => result.current.speak('Hello'));
    const utterance = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    expect(utterance.voice).toBeNull();
    expect(utterance.lang).toMatch(/^en/);
  });

  it("'not-allowed' marks blocked and does not retry; 'interrupted' / 'canceled' do not", () => {
    usePreferencesStore.setState({ voiceEnabled: true });
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const { result } = renderHook(() => useMascotVoice());

    act(() => result.current.speak('One'));
    const first = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    act(() => first.onerror?.call(first, { error: 'not-allowed' } as SpeechSynthesisErrorEvent));
    expect(result.current.status).toBe('blocked');
    expect(speak).toHaveBeenCalledTimes(1); // no automatic retry

    act(() => result.current.speak('Two'));
    const second = speak.mock.calls[1][0] as SpeechSynthesisUtterance;
    act(() => second.onerror?.call(second, { error: 'interrupted' } as SpeechSynthesisErrorEvent));
    expect(result.current.status).toBe('idle');

    act(() => result.current.speak('Three'));
    const third = speak.mock.calls[2][0] as SpeechSynthesisUtterance;
    act(() => third.onerror?.call(third, { error: 'canceled' } as SpeechSynthesisErrorEvent));
    expect(result.current.status).toBe('idle');
  });

  it('ignores a late error from an utterance that has since been replaced', () => {
    const speak = vi.spyOn(window.speechSynthesis, 'speak');
    const { result } = renderHook(() => useMascotVoice());
    act(() => result.current.speak('One'));
    const old = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    act(() => result.current.speak('Two')); // replaces it (a replay)
    act(() => old.onerror?.call(old, { error: 'not-allowed' } as SpeechSynthesisErrorEvent));
    expect(result.current.status).not.toBe('blocked');
  });

  it('stop() cancels without touching the saved preference', () => {
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    const { result } = renderHook(() => useMascotVoice());
    cancel.mockClear();
    act(() => result.current.stop());
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(usePreferencesStore.getState().voiceEnabled).toBe(true);
  });

  it('toggleEnabled returns the new value, persists it, and cancels speech when turning off', () => {
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    const { result } = renderHook(() => useMascotVoice());
    cancel.mockClear();
    let next = true;
    act(() => {
      next = result.current.toggleEnabled();
    });
    expect(next).toBe(false);
    expect(usePreferencesStore.getState().voiceEnabled).toBe(false);
    expect(cancel).toHaveBeenCalled();
  });

  it('cancels any speech it started when the component unmounts (navigating away)', () => {
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    const { result, unmount } = renderHook(() => useMascotVoice());
    act(() => result.current.speak('Hello'));
    cancel.mockClear();
    unmount();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('does NOT cancel on unmount when it never started anything (must not cut off another component\'s speech)', () => {
    const cancel = vi.spyOn(window.speechSynthesis, 'cancel');
    const { unmount } = renderHook(() => useMascotVoice());
    cancel.mockClear();
    unmount();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('reports unsupported, without throwing, when SpeechSynthesis does not exist', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
    // @ts-expect-error — test-only: simulating a browser with no SpeechSynthesis at all
    delete window.speechSynthesis;
    try {
      const { result } = renderHook(() => useMascotVoice());
      expect(result.current.supported).toBe(false);
      expect(result.current.status).toBe('unsupported');
      expect(() => act(() => result.current.speak('Hello'))).not.toThrow();
      expect(() => act(() => result.current.stop())).not.toThrow();
    } finally {
      if (descriptor) Object.defineProperty(window, 'speechSynthesis', descriptor);
    }
  });
});
