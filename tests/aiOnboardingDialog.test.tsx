import { describe, it, expect } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { AiOnboardingDialog } from '@/features/ai/components/AiOnboardingDialog';
import { usePreferencesStore } from '@/lib/store/preferences';

describe('AiOnboardingDialog — Phase 1.3 Fix B (real component mount)', () => {
  it('shows and asks for a name when none is known yet', () => {
    render(<AiOnboardingDialog />);
    expect(screen.getByText('Meet Your Personal AI Study Assistant')).toBeInTheDocument();
    expect(screen.getByLabelText(/What should I call you/)).toBeInTheDocument();
  });

  it('does NOT show, and silently marks itself seen, when a display name is already known', () => {
    act(() => {
      usePreferencesStore.getState().setDisplayName('Priya');
    });
    render(<AiOnboardingDialog />);
    expect(screen.queryByText('Meet Your Personal AI Study Assistant')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('ar-ai-onboarding-seen')).toBe('true');
  });

  it('Skip does not set a name and still marks the dialog seen', () => {
    render(<AiOnboardingDialog />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(usePreferencesStore.getState().displayName).toBe('');
    expect(window.localStorage.getItem('ar-ai-onboarding-seen')).toBe('true');
  });
});
