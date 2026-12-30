import { describe, it, expect, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { OnboardingTour } from '@/components/OnboardingTour';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
import { useOnboardingTourStore } from '@/lib/store/onboardingTour';
import { __recomputeFirstVisitSeenForTests } from '@/lib/store/firstVisitSeen';

// Phase 1.5 §5A: the Phase 1.4 report classified Scenario B/G as PASS partly on structural
// reasoning (e.g. "a fresh mount re-reads storage, so this should work"). These tests remove
// that reasoning step — they perform the actual navigation and the actual unmount/remount,
// and assert on what's actually in the DOM afterward.
//
// Phase 1.8 replaced the auto-launching tour with a purely manual one (see
// tourDismissalIntegration.test.tsx for the decoupling itself); the scenarios below are
// updated for that, not rewritten from scratch — the storage/migration guarantees they exist
// to protect are unchanged.

// Mimics the real app's shape closely enough for this: OnboardingTour mounted globally
// (as it is in RootLayout, on every route), FirstVisitWelcomeCard scoped to "/" only (as it
// is on the real HomePage).
function TestApp({ initialPath }: { initialPath: string }) {
  return (
    <MemoryRouter initialEntries={[initialPath]}>
      <OnboardingTour />
      <Routes>
        <Route path="/academic/cgpa" element={<Link to="/">Go to homepage</Link>} />
        <Route path="/" element={<FirstVisitWelcomeCard />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Scenario B — non-home route, THEN a real route change to "/"', () => {
  it('mascot welcome is not mounted at all on the non-home route (nor is the tour — manual-only since Phase 1.8), and appears after really navigating home', async () => {
    const user = userEvent.setup();
    render(<TestApp initialPath="/academic/cgpa" />);

    // Neither overlay is in the tree yet on this route: FirstVisitWelcomeCard is HomePage-only
    // by construction, and the tour (Phase 1.8) never shows itself automatically anywhere.
    expect(screen.queryByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument();

    // A real route change, not a remount of the same component — click the actual link.
    await user.click(screen.getByRole('link', { name: 'Go to homepage' }));

    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).not.toBeInTheDocument();
  });
});

describe('Scenario G — real reload (full unmount, then a fresh mount reading the same persisted storage)', () => {
  it('a visitor mid-way through being migrated as existing stays migrated after a reload', () => {
    window.localStorage.setItem('ar-last-visit', new Date().toISOString());
    __recomputeFirstVisitSeenForTests();
    const { unmount } = render(<TestApp initialPath="/" />);
    expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument();
    unmount(); // full teardown — not just a re-render of the same instance

    // A real page reload re-executes the whole script, including the store module's
    // top-level `computeInitialSeen()` call — __recomputeFirstVisitSeenForTests() stands in for
    // that here, since the store itself (unlike the old per-mount useState this replaced)
    // otherwise stays loaded in memory across a same-process remount.
    __recomputeFirstVisitSeenForTests();
    render(<TestApp initialPath="/" />); // a genuinely new mount, same as a page reload
    expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument();
  });

  it('a genuinely-new, still-undecided visitor does not get spuriously migrated by a reload', () => {
    window.localStorage.setItem('ar-onboarding-seen', 'true'); // old tour flag only, no other evidence
    __recomputeFirstVisitSeenForTests();
    const { unmount } = render(<TestApp initialPath="/" />);
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
    unmount();

    __recomputeFirstVisitSeenForTests();
    render(<TestApp initialPath="/" />);
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
  });
});

describe('Storage failure — operations that genuinely throw, not just "unavailable"', () => {
  it('FirstVisitWelcomeCard renders without crashing when localStorage.getItem throws', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    __recomputeFirstVisitSeenForTests(); // itself reads storage — exercise the same failure path
    expect(() => render(<TestApp initialPath="/" />)).not.toThrow();
    spy.mockRestore();
  });

  it('a manually-opened OnboardingTour closes via Skip without crashing or touching storage', async () => {
    // Phase 1.8: OnboardingTour no longer reads or writes any storage key at all (no more
    // "don't show again" flag — see its own file) — opening/closing it is pure in-memory
    // Zustand state, so there is no storage-throw scenario left to defend against here. This
    // keeps the describe block's remaining coverage: the overlay itself still opens and
    // closes correctly through the real store and real button, even under a storage mock
    // that would have broken the old implementation's close() path.
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    });
    const user = userEvent.setup();
    render(<TestApp initialPath="/" />);
    act(() => useOnboardingTourStore.getState().open());
    expect(await screen.findByRole('dialog', { name: 'Welcome to ALLROUNDER HELPER' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    spy.mockRestore();
  });

  it('sessionStorage throwing on read does not crash the migration check', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage) {
      if (this === window.sessionStorage) throw new DOMException('blocked', 'SecurityError');
      return null;
    });
    __recomputeFirstVisitSeenForTests();
    expect(() => render(<TestApp initialPath="/" />)).not.toThrow();
    spy.mockRestore();
  });
});
