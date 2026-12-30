import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
import { usePreferencesStore } from '@/lib/store/preferences';
import { __recomputeFirstVisitSeenForTests } from '@/lib/store/firstVisitSeen';

// These are REAL mounts of the actual shipped component via jsdom (not copied logic, unlike
// the earlier Node simulations) — real React render, real effects, real StrictMode
// double-invoke behavior. What this does NOT cover: real layout/paint (jsdom has no renderer),
// real SpeechSynthesis (tests/setup.ts installs a minimal fake so the code path runs without
// crashing — it proves useMascotVoice's own call sequence, not actual audio), and real browser
// storage-event timing across tabs.

function renderCard(strict = false) {
  const ui = (
    <MemoryRouter initialEntries={['/']}>
      <FirstVisitWelcomeCard />
    </MemoryRouter>
  );
  return render(strict ? <React.StrictMode>{ui}</React.StrictMode> : ui);
}

describe('FirstVisitWelcomeCard — first-visit + migration (real component mount)', () => {
  it('renders immediately for a brand-new visitor — Phase 1.8: no longer waits on the (now purely manual) app tour', () => {
    renderCard();
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
  });

  it('still renders for a visitor who only ever completed the OLD tour (ar-onboarding-seen=true) with no other usage evidence — that flag alone is not "existing user" evidence', () => {
    window.localStorage.setItem('ar-onboarding-seen', 'true');
    __recomputeFirstVisitSeenForTests();
    renderCard();
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
  });

  it('does NOT render for an existing user (ar-last-visit present) — migration check', () => {
    window.localStorage.setItem('ar-last-visit', new Date().toISOString());
    __recomputeFirstVisitSeenForTests();
    renderCard();
    expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem('ar-home-welcome-seen')).toBe('true'); // migrated silently
  });

  it('saving a name from the card itself sets it in the real preferences store, then dismisses', async () => {
    const user = userEvent.setup();
    renderCard();

    const input = screen.getByPlaceholderText('What should I call you? (optional)');
    await user.type(input, 'Arjun');
    await user.click(screen.getByRole('button', { name: "Let's get started" }));

    expect(usePreferencesStore.getState().displayName).toBe('Arjun');
    // The card's preference is already true in the store at this point, but AnimatePresence
    // plays its real exit transition before actually unmounting — this confirms that
    // transition genuinely runs and completes, not just that the state flipped.
    await waitForElementToBeRemoved(() => screen.queryByRole('region', { name: 'Welcome' }));
  });

  // Note: a display name already being known is itself one of hasExistingUsageEvidence's
  // signals (see firstVisitSeen.ts), so a name set *before* this card's migration check runs
  // makes it skip itself entirely — by design, not a bug. The heading's "Hey, {name}!" branch
  // exists for the narrow window where a name was set through some other path (e.g. a second
  // tab) after this card already became eligible but before it was dismissed; that's not
  // practically exercisable as a clean, isolated unit test, so it's left as a documented,
  // deliberate edge rather than forced into a brittle test.
});

describe('FirstVisitWelcomeCard — React StrictMode (real double-invoke, not reasoned about)', () => {
  it('attempts speech exactly once, not twice, under StrictMode\'s dev double effect invoke', () => {
    vi.useFakeTimers();
    try {
      const speakSpy = vi.spyOn(window.speechSynthesis, 'speak');
      renderCard(true);
      // The greeting is deferred (~600ms, see SPEAK_DELAY_MS) so it lands with the bubble's
      // entrance; nothing is spoken synchronously during mount any more.
      expect(speakSpy).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      expect(speakSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
