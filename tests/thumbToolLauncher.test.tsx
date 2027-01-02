import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThumbToolLauncher } from '../src/components/layout/ThumbToolLauncher';

describe('ThumbToolLauncher', () => {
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
});
