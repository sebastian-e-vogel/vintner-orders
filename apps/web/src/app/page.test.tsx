import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  customersFixture as customers,
  producersFixture,
  winesFixture as wines,
} from '@/features/order/testData';
import {
  getCustomer,
  getLastTime,
  getProducers,
  getRecentWines,
  getWines,
} from '@/features/order/api';
import Home from './page';

vi.mock('@/features/settings/api', () => ({
  getInventoryPolicy: async () => ({
    policy: 'strict',
    changedAt: '2026-11-02T14:30:00.000Z',
  }),
}));
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/features/order/api', () => ({
  getCustomer: vi.fn(
    async (id: string) =>
      customers.find((customer) => customer.id === id) ?? null,
  ),
  getWines: vi.fn(async () => ({
    status: 'ok' as const,
    wines,
    nextCursor: null as string | null,
  })),
  getProducers: vi.fn(async () => producersFixture),
  getRecentWines: vi.fn(async () => wines.slice(0, 2)),
  getLastTime: vi.fn(async () => null),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const renderHome = async (searchParams: Record<string, string | string[]>) =>
  render(await Home({ searchParams: Promise.resolve(searchParams) }));

describe('Home page', () => {
  it('renders the heading and the caller section with nothing selected', async () => {
    await renderHome({});
    expect(
      screen.getByRole('heading', { name: 'New order request', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Customer')).toHaveValue('');
  });

  it('shows the recent wines from the API', async () => {
    await renderHome({});
    expect(
      screen.getByRole('heading', { name: 'Your recent wines' }),
    ).toBeVisible();
    expect(
      screen.getByText(/^The last 2 different wines you added/),
    ).toBeVisible();
  });

  it('selects the customer from ?customer=', async () => {
    await renderHome({ customer: 'cus_harbour' });
    expect(screen.getByLabelText('Customer')).toHaveValue('Harbour Wine Bar');
    expect(getCustomer).toHaveBeenCalledWith('cus_harbour');
  });

  it('shows the last-time card only once a customer is selected', async () => {
    await renderHome({ customer: 'cus_harbour' });
    expect(
      screen.getByRole('heading', { name: 'Last time', level: 2 }),
    ).toBeInTheDocument();
  });

  it('has no last-time card with nothing selected, and does not read it', async () => {
    vi.mocked(getLastTime).mockClear();
    await renderHome({});
    expect(getLastTime).not.toHaveBeenCalled();
    expect(screen.queryByText('Last time')).not.toBeInTheDocument();
  });

  it.each([
    ['unknown', { customer: 'nope' }],
    ['repeated', { customer: ['cus_harbour', 'cus_oakroom'] }],
  ])('selects nothing for a %s id', async (_, params) => {
    vi.mocked(getLastTime).mockClear();
    await renderHome(params);
    expect(screen.getByLabelText('Customer')).toHaveValue('');
    expect(getLastTime).not.toHaveBeenCalled();
  });

  it('shows the empty states when the API has no data', async () => {
    vi.mocked(getWines).mockResolvedValueOnce({
      status: 'ok',
      wines: [],
      nextCursor: null,
    });
    vi.mocked(getRecentWines).mockResolvedValueOnce([]);
    await renderHome({});
    expect(screen.getByText('No wines to show.')).toBeVisible();
    expect(screen.getByText("You haven't added any wines yet.")).toBeVisible();
  });

  it('rejects when the last-time read fails', async () => {
    vi.mocked(getLastTime).mockRejectedValueOnce(new Error('API down'));
    await expect(
      Home({ searchParams: Promise.resolve({ customer: 'cus_harbour' }) }),
    ).rejects.toThrow('API down');
  });

  it('asks the API for the search from ?q= and shows it in the input', async () => {
    vi.mocked(getWines).mockClear();
    await renderHome({ q: ' pinot ' });
    expect(getWines).toHaveBeenCalledWith({
      q: 'pinot',
      producer: undefined,
      cursor: undefined,
    });
    expect(screen.getByLabelText('Search name or SKU')).toHaveValue('pinot');
  });

  it.each([
    ['too short', { q: 'pi' }],
    ['repeated', { q: ['pinot', 'riesling'] }],
  ])('does not send a %s q to the API', async (_, params) => {
    vi.mocked(getWines).mockClear();
    await renderHome(params);
    expect(getWines).toHaveBeenCalledWith({
      q: undefined,
      producer: undefined,
      cursor: undefined,
    });
  });

  it('asks the API for ?producer= as given and shows it selected', async () => {
    vi.mocked(getWines).mockClear();
    await renderHome({ producer: ' Bellerive ' });
    expect(getWines).toHaveBeenCalledWith({
      q: undefined,
      producer: ' Bellerive ',
      cursor: undefined,
    });
    expect(screen.getByLabelText('Show')).toHaveValue(' Bellerive ');
  });

  it('asks the API for ?sku= and tells which SKU is shown', async () => {
    vi.mocked(getWines).mockClear();
    await renderHome({ sku: 'AUB-PN-21-750' });
    expect(getWines).toHaveBeenCalledWith({
      q: undefined,
      producer: undefined,
      sku: 'AUB-PN-21-750',
      cursor: undefined,
    });
    expect(screen.getByText('Showing AUB-PN-21-750')).toBeVisible();
  });

  it.each([
    ['repeated', { sku: ['A', 'B'] }],
    ['empty', { sku: '' }],
  ])('does not send a %s sku', async (_, params) => {
    vi.mocked(getWines).mockClear();
    await renderHome(params);
    expect(getWines).toHaveBeenCalledWith({
      q: undefined,
      producer: undefined,
      cursor: undefined,
    });
  });

  it.each([
    ['repeated', { producer: ['Bellerive', 'Domaine Aubert'] }],
    ['empty', { producer: '' }],
  ])('does not send a %s producer', async (_, params) => {
    vi.mocked(getWines).mockClear();
    await renderHome(params);
    expect(getWines).toHaveBeenCalledWith({
      q: undefined,
      producer: undefined,
      cursor: undefined,
    });
  });

  it('fills the select from the producers API, not from the wines', async () => {
    vi.mocked(getProducers).mockResolvedValueOnce(['Zeta Cellars']);
    await renderHome({});
    expect(
      within(screen.getByLabelText('Show'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['All producers', 'Zeta Cellars']);
  });

  it('keeps the page when the producers fail, with a note', async () => {
    vi.mocked(getProducers).mockRejectedValueOnce(new Error('API down'));
    await renderHome({ producer: 'Bellerive' });
    expect(
      screen.getByText('The producer list could not be loaded.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Show')).toHaveValue('Bellerive');
  });

  it('asks for the page of ?cursor=, and the first one of a repeated cursor', async () => {
    vi.mocked(getWines).mockClear();
    await renderHome({ cursor: ['c1', 'c2'] });
    expect(getWines).toHaveBeenCalledWith({
      q: undefined,
      producer: undefined,
      cursor: 'c1',
    });
  });

  it('shows a way back when the cursor is bad or expired', async () => {
    vi.mocked(getWines).mockResolvedValueOnce({ status: 'invalid-cursor' });
    await renderHome({ cursor: 'gone' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This page of wines is not available',
    );
    expect(screen.getByRole('link', { name: 'Back to first' })).toBeVisible();
    expect(screen.getByLabelText('Search name or SKU')).toBeVisible();
  });

  it('shows an inline error when the wines fail, keeping the rest of the page', async () => {
    vi.mocked(getWines).mockRejectedValueOnce(new Error('API down'));
    await renderHome({ q: 'pinot' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Wines could not be loaded.',
    );
    expect(screen.getByLabelText('Search name or SKU')).toHaveValue('pinot');
    expect(screen.getByLabelText('Customer')).toBeVisible();
  });

  it('rejects when another read fails, so error.tsx takes over', async () => {
    vi.mocked(getRecentWines).mockRejectedValueOnce(new Error('API down'));
    await expect(Home({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      'API down',
    );
  });
});
