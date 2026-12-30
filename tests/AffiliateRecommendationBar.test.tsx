import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AffiliateRecommendationBar } from '@/features/affiliate/AffiliateRecommendationBar';

const validPayload = {
  items: [
    { id: 1, name: 'Adjustable Laptop Stand', category: 'laptop-accessories', description: 'd', recommendedFor: 'Study desks', indiaLink: 'https://link.amazon/a', usaLink: 'https://amzn.to/b' },
  ],
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AffiliateRecommendationBar — real component mount', () => {
  it('renders nothing while the feed is loading', () => {
    (fetch as ReturnType<typeof vi.fn>).mockImplementation(() => new Promise(() => {})); // never resolves
    const { container } = render(<AffiliateRecommendationBar context="home" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing on an empty feed', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => ({ items: [] }) });
    const { container } = render(<AffiliateRecommendationBar context="home" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('renders nothing on a feed error with no cache available', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const { container } = render(<AffiliateRecommendationBar context="home" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('shows the product with BOTH regional links, clearly labeled as affiliate, once ready', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => validPayload });
    render(<AffiliateRecommendationBar context="home" />);

    expect(await screen.findByText('Adjustable Laptop Stand')).toBeInTheDocument();
    expect(screen.getByText(/Affiliate recommendations/)).toBeInTheDocument();
    const indiaLink = screen.getByRole('link', { name: /India/ });
    const usaLink = screen.getByRole('link', { name: /US/ });
    expect(indiaLink).toHaveAttribute('href', 'https://link.amazon/a');
    expect(usaLink).toHaveAttribute('href', 'https://amzn.to/b');
    // Neither link is silently rewritten or shortened.
    expect(indiaLink.getAttribute('href')).toBe(validPayload.items[0].indiaLink);
  });

  it('dismissing a recommendation removes it and the bar disappears when nothing is left', async () => {
    const user = userEvent.setup();
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, json: async () => validPayload });
    render(<AffiliateRecommendationBar context="home" />);

    const dismissBtn = await screen.findByRole('button', { name: /Dismiss Adjustable Laptop Stand/ });
    await user.click(dismissBtn);

    expect(screen.queryByText('Adjustable Laptop Stand')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('ar-affiliate-dismissed')).toBe('[1]');
  });
});
