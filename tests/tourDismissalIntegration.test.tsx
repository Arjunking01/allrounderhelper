import { describe, it, expect } from 'vitest';
import { act, render, screen, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { OnboardingTour } from '@/components/OnboardingTour';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
import { useOnboardingTourStore } from '@/lib/store/onboardingTour';

// Both components mounted together, exactly as they are in the real app (both live under
// RootLayout / HomePage). Phase 1.8 replaced the old auto-launching tour (which raced the
// mascot hero for the screen on a genuine first visit — confirmed with real Chromium
// screenshots against truly empty storage, something the isolated harness never exercised
// because it always pre-seeded `ar-onboarding-seen: true`) with a purely manual tour,
// opened only via useOnboardingTourStore (see Settings' "Show app tour" control). This file
// now covers that the two are properly decoupled, not the old blocking behavior.

function renderBoth() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <OnboardingTour />
      <FirstVisitWelcomeCard />
    </MemoryRouter>
  );
}

describe('OnboardingTour + FirstVisitWelcomeCard mounted together (real integration)', () => {
  it('on a genuine first visit, the mascot hero is visible immediately and the tour is not', () => {
    renderBoth();
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).not.toBeInTheDocument();
  });

  it('opening the tour manually does not hide the mascot hero underneath it', () => {
    renderBoth();
    act(() => useOnboardingTourStore.getState().open());

    expect(screen.getByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).toBeInTheDocument();
    // Still in the DOM — the tour is an overlay, not something that unmounts the hero.
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
  });

  it('closing a manually-opened tour leaves the mascot hero exactly as it was', async () => {
    const user = userEvent.setup();
    renderBoth();
    act(() => useOnboardingTourStore.getState().open());
    expect(screen.getByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Skip' }));

    expect(screen.queryByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
    // Dismissing the manual tour must never touch the hero's own storage key.
    expect(window.localStorage.getItem('ar-home-welcome-seen')).not.toBe('true');
  });

  it('dismissing the mascot hero (Skip for now) does not open the tour', async () => {
    const user = userEvent.setup();
    renderBoth();
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    // AnimatePresence plays a real exit transition before actually unmounting (same as
    // firstVisitWelcome.test.tsx's save-then-dismiss case) — asserting immediately would
    // catch it mid-exit, still technically present.
    await waitForElementToBeRemoved(() => screen.queryByRole('region', { name: 'Welcome' }));
    expect(screen.queryByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).not.toBeInTheDocument();
  });
});
