import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
import { FloatingAiButton } from '@/components/FloatingAiButton';

// Covers the exact regression found while building this: FirstVisitWelcomeCard and
// FloatingAiButton both read useFirstVisitWelcome(). When that was backed by a plain
// per-instance useState, dismissing the hero updated FirstVisitWelcomeCard's own copy but
// left FloatingAiButton showing its stale, hero-still-active snapshot — confirmed with real
// Chromium screenshots (the floating button simply never reappeared after Skip). Fixed by
// moving `seen` into the shared firstVisitSeen.ts Zustand store; these tests assert the
// synchronized behavior directly, at the React Testing Library level, rather than relying on
// screenshots alone to catch a future regression here.

function TestApp({ initialPath = '/' }: { initialPath?: string }) {
  return (
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <FirstVisitWelcomeCard />
              <FloatingAiButton />
            </>
          }
        />
        <Route path="/ai-assistant" element={<h1>AI Assistant</h1>} />
        <Route path="/academic/cgpa" element={<FloatingAiButton />} />
      </Routes>
    </MemoryRouter>
  );
}

const floatingAiName = 'Ask ALLROUNDER HELPER AI';

describe('First-visit hero and floating Ask AI — shared state', () => {
  it('fresh visitor: hero is visible, floating Ask AI is hidden, in-flow Ask AI chip is shown instead', () => {
    render(<TestApp />);
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: floatingAiName })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask AI' })).toBeInTheDocument();
  });

  it('dismissing the hero via Skip immediately restores the floating Ask AI button (both components stay in sync)', async () => {
    const user = userEvent.setup();
    render(<TestApp />);

    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument());

    expect(screen.getByRole('button', { name: floatingAiName })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask AI' })).not.toBeInTheDocument();
  });

  it('dismissing the hero via Let\'s get started also restores the floating Ask AI button', async () => {
    const user = userEvent.setup();
    render(<TestApp />);

    await user.click(screen.getByRole('button', { name: "Let's get started" }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument());

    expect(screen.getByRole('button', { name: floatingAiName })).toBeInTheDocument();
  });

  it('the in-flow Ask AI chip navigates to the real AI assistant route, same as the floating button would', async () => {
    const user = userEvent.setup();
    render(<TestApp />);
    await user.click(screen.getByRole('button', { name: 'Ask AI' }));
    expect(await screen.findByRole('heading', { name: 'AI Assistant' })).toBeInTheDocument();
  });

  it('the floating Ask AI button navigates to the AI assistant once the hero is gone', async () => {
    const user = userEvent.setup();
    render(<TestApp />);
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: floatingAiName }));
    expect(await screen.findByRole('heading', { name: 'AI Assistant' })).toBeInTheDocument();
  });

  it('on a route other than "/", floating Ask AI behaves normally regardless of hero state', () => {
    render(<TestApp initialPath="/academic/cgpa" />);
    // The hero is HomePage-only and was never mounted here; FloatingAiButton must not have
    // hidden itself just because `heroActive` happens to be true in the shared store from a
    // theoretical still-fresh visitor — route is the deciding factor, not hero state alone.
    expect(screen.getByRole('button', { name: floatingAiName })).toBeInTheDocument();
  });
});
