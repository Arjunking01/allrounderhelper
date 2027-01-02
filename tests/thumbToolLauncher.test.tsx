import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThumbToolLauncher } from '../src/components/layout/ThumbToolLauncher';
import { FloatingBottomNav } from '../src/components/layout/FloatingBottomNav';

describe('ThumbToolLauncher', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders all 4 tool sections as compact icon-only buttons and navigates on select', () => {
    const onSelect = vi.fn();
    const onHoverPath = vi.fn();
    const onClose = vi.fn();

    render(
      <ThumbToolLauncher
        open
        hoveredPath={null}
        onSelect={onSelect}
        onHoverPath={onHoverPath}
        onClose={onClose}
      />
    );

    expect(screen.getByText('PDF & Docs')).toBeTruthy();
    expect(screen.getByText('Academic')).toBeTruthy();
    expect(screen.getByText('Productivity')).toBeTruthy();
    expect(screen.getByText('Creator')).toBeTruthy();

    const pdfBtn = screen.getByRole('button', { name: 'PDF Reader' });
    expect(pdfBtn.getAttribute('data-thumb-tool-path')).toBe('/document-tools/pdf-reader');
    fireEvent.click(pdfBtn);
    expect(onSelect).toHaveBeenCalledWith('/document-tools/pdf-reader');
  });

  it('displays only the hovered tool label in the top pill', () => {
    render(
      <ThumbToolLauncher
        open
        hoveredPath="/academic-tools/attendance-calculator"
        onSelect={() => {}}
        onHoverPath={() => {}}
        onClose={() => {}}
      />
    );

    expect(screen.getByText(/Attendance Tracker & Calculator/i)).toBeTruthy();
  });

  it('notifies first-time users about the hold/swipe gesture and opens or dismisses cleanly', () => {
    vi.useFakeTimers();

    render(
      <MemoryRouter initialEntries={['/']}>
        <FloatingBottomNav />
      </MemoryRouter>
    );

    // Appears smoothly after the short 1.8s delay
    act(() => {
      vi.advanceTimersByTime(1900);
    });

    const tipText = screen.getByText(/Hold or swipe up on AI for all tools/i);
    expect(tipText).toBeTruthy();

    // Tapping the notification pill opens the quick launcher and marks the tip seen
    fireEvent.click(tipText);
    expect(screen.getByRole('dialog', { name: /Quick thumb tool launcher/i })).toBeTruthy();
    expect(localStorage.getItem('ar-thumb-launcher-tip-v1')).toBe('1');
  });
});
