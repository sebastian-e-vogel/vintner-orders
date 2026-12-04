import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { InventoryPolicy } from '@/lib/inventoryPolicy';
import { producersFixture, winesFixture } from './testData';
import { allProducers, WineSection } from './WineSection';
import type { Wine } from '@vintner/contracts';

function Harness({
  policy,
  wines = winesFixture,
  query = '',
  sku = '',
  producers = producersFixture,
  initialProducer = allProducers,
  isSearching = false,
  hasError = false,
  cursor = '',
  nextCursor = null,
  invalidCursor = false,
  onSearchChange = () => {},
  onShowAllWines = () => {},
}: {
  policy: InventoryPolicy;
  wines?: Wine[];
  query?: string;
  sku?: string;
  producers?: string[] | null;
  initialProducer?: string;
  isSearching?: boolean;
  hasError?: boolean;
  cursor?: string;
  nextCursor?: string | null;
  invalidCursor?: boolean;
  onSearchChange?: (query: string) => void;
  onShowAllWines?: () => void;
}) {
  const [lines, setLines] = useState<Record<string, string>>({});
  const [producer, setProducer] = useState(initialProducer);
  return (
    <WineSection
      wines={wines}
      cursor={cursor}
      nextCursor={nextCursor}
      invalidCursor={invalidCursor}
      pageHref={(next) => (next ? `/?cursor=${next}` : '/')}
      lines={lines}
      policy={policy}
      lastTimeQuantities={{}}
      statusMessage=""
      query={query}
      sku={sku}
      onShowAllWines={onShowAllWines}
      isSearching={isSearching}
      hasError={hasError}
      onSearchChange={onSearchChange}
      producers={producers}
      producer={producer}
      onProducerChange={setProducer}
      onQuantityChange={(id, text) => setLines((c) => ({ ...c, [id]: text }))}
    />
  );
}

// wine_03: 120 avail, wine_04: 36, wine_14: 5 (low), wine_06: 0 stock, wine_07: 9
const qty = (name: RegExp | string) => screen.getByRole('textbox', { name });
const aubrey1500 = /Domaine Aubrey Pinot Noir Reserve 2022, 1\.5 L/;
const holtz2023 = /Holtz Estate Riesling Kabinett 2023, 750 ml/;

function setup(policy: InventoryPolicy, wines?: Wine[]) {
  render(<Harness policy={policy} wines={wines} />);
  return userEvent.setup();
}

describe('WineSection catalog', () => {
  it('shows the step heading and one group per producer', () => {
    setup('strict');
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /Wines — type a quantity to add it/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Riverstone' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('heading', { level: 4, name: 'Pinot Noir Reserve' }),
    ).toHaveLength(2);
    expect(screen.queryByText(/confirm which one/)).not.toBeInTheDocument();
  });

  it('shows vintage, region, size, SKU and availability on each row', () => {
    setup('strict');
    const row = qty(holtz2023).closest('li')!;
    expect(within(row).getByText('2023')).toBeVisible();
    expect(within(row).getByText('Mosel')).toHaveClass('text-muted');
    expect(within(row).getByText('750 ml')).toBeVisible();
    expect(within(row).getByText('HOL-RI-23-750')).toBeVisible();
    expect(within(row).getByText('5 available')).toHaveClass('text-warning');
    expect(screen.getByText('120 available')).toHaveClass('text-success');
    expect(screen.getAllByText('Out of stock')[0]).toHaveClass('text-danger');
  });

  it('shows NV with an accessible expansion and labels the input Non-vintage', () => {
    setup('strict');
    const input = qty('Quantity for Bellerive Rosato Non-vintage, 750 ml');
    const abbr = within(input.closest('li')!).getByText('NV');
    expect(abbr).toHaveAttribute('title', 'Non-vintage');
  });

  it('reports the picked producer, and All producers as an empty one', async () => {
    const onProducerChange = vi.fn();
    render(
      <WineSection
        wines={winesFixture}
        cursor=""
        nextCursor={null}
        invalidCursor={false}
        pageHref={() => '/'}
        lines={{}}
        policy="strict"
        lastTimeQuantities={{}}
        statusMessage=""
        query=""
        isSearching={false}
        hasError={false}
        producers={producersFixture}
        producer=""
        onSearchChange={() => {}}
        onProducerChange={onProducerChange}
        onShowAllWines={() => {}}
        onQuantityChange={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Show'), 'Domaine Aubert');
    expect(onProducerChange).toHaveBeenLastCalledWith('Domaine Aubert');
  });

  it('shows every row it is given: filtering is the server job', () => {
    setup(
      'strict',
      winesFixture.filter((w) => w.producer === 'Bellerive'),
    );
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent),
    ).toEqual(['Bellerive']);
    expect(
      within(screen.getByLabelText('Show')).getAllByRole('option').length,
    ).toBe(producersFixture.length + 1);
  });

  it('offers All producers first, then producers alphabetically', () => {
    setup('strict');
    const options = within(screen.getByLabelText('Show'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options[0]).toBe('All producers');
    expect(options[1]).toBe('Bellerive');
    expect(options.slice(1)).toEqual(
      [...options.slice(1)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('keeps an unknown producer as the selected option', () => {
    render(<Harness policy="strict" wines={[]} initialProducer="Nobody" />);
    expect(screen.getByLabelText('Show')).toHaveValue('Nobody');
    expect(
      within(screen.getByLabelText('Show')).getAllByRole('option')[1],
    ).toHaveTextContent('Nobody');
  });

  it('notes the SKU shown and offers Show all wines', async () => {
    const onShowAllWines = vi.fn();
    render(
      <Harness
        policy="strict"
        sku={winesFixture[0].sku}
        wines={[winesFixture[0]]}
        onShowAllWines={onShowAllWines}
      />,
    );
    expect(screen.getByText(`Showing ${winesFixture[0].sku}`)).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Show all wines' }),
    );
    expect(onShowAllWines).toHaveBeenCalledOnce();
  });

  it('says no wine has the SKU instead of the generic empty text', () => {
    render(<Harness policy="strict" sku="NOPE" wines={[]} />);
    expect(screen.getByText('No wine with SKU NOPE.')).toBeVisible();
    expect(screen.queryByText('No wines to show.')).not.toBeInTheDocument();
  });

  it('says no wines match the producer and offers all producers', async () => {
    const user = userEvent.setup();
    render(<Harness policy="strict" wines={[]} initialProducer="Nobody" />);
    expect(screen.getByText(/No wines match/)).toHaveTextContent(
      'No wines match the producer “Nobody”.',
    );
    expect(
      screen.queryByRole('button', { name: 'Clear search' }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Show all producers' }),
    );
    expect(screen.getByLabelText('Show')).toHaveValue('');
  });

  it('names the search and the producer together, with both buttons', () => {
    render(
      <Harness
        policy="strict"
        wines={[]}
        query="zzz"
        initialProducer="Nobody"
      />,
    );
    expect(screen.getByText(/No wines match/)).toHaveTextContent(
      'No wines match “zzz” from the producer “Nobody”.',
    );
    expect(screen.getByRole('button', { name: 'Clear search' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Show all producers' }),
    ).toBeVisible();
  });

  it('falls back to the current producer and a note when the list failed', () => {
    render(
      <Harness policy="strict" producers={null} initialProducer="Bellerive" />,
    );
    expect(
      screen.getByText('The producer list could not be loaded.'),
    ).toBeVisible();
    const options = within(screen.getByLabelText('Show'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options).toEqual(['All producers', 'Bellerive']);
  });

  it('shows the empty state when there are no wines', () => {
    setup('strict', []);
    expect(screen.getByText('No wines to show.')).toBeVisible();
  });
});

describe('WineSection quantities', () => {
  it('puts a wine in the request when typing, dropping non-digits and zeros', async () => {
    const user = setup('flexible');
    const input = qty(holtz2023);
    await user.type(input, '0a3');
    expect(input).toHaveValue('3');
    expect(screen.getByText('Within stock')).toBeVisible();
    expect(input.closest('li')).toHaveClass('bg-success-soft');
    expect(
      qty(/Holtz Estate Riesling Kabinett 2022/).closest('li'),
    ).not.toHaveClass('bg-success-soft');
  });

  it('keeps the line with an empty quantity when cleared', async () => {
    const user = setup('flexible');
    const input = qty(holtz2023);
    await user.type(input, '3');
    await user.clear(input);
    expect(screen.getByText('Enter a quantity')).toBeVisible();
    expect(input.closest('li')).toHaveClass('bg-warning-soft');
  });

  it('describes the input by its status', async () => {
    const user = setup('flexible');
    const input = qty(holtz2023);
    await user.type(input, '3');
    expect(input).toHaveAccessibleDescription('Within stock');
  });

  it('flags a bad quantity as invalid', async () => {
    const user = setup('flexible');
    const input = qty(holtz2023);
    await user.type(input, '1000');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText('Quantity must be a whole number from 1 to 999.'),
    ).toBeVisible();
  });

  it('under flexible, zero stock accepts input and shows Short by N', async () => {
    const user = setup('flexible');
    const input = qty(aubrey1500);
    expect(input).toBeEnabled();
    await user.type(input, '4');
    expect(
      screen.getByText('Short by 4 — kept, flagged for reviewer'),
    ).toBeVisible();
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('under strict, zero stock is disabled with a reason', () => {
    setup('strict');
    expect(qty(aubrey1500)).toBeDisabled();
    expect(qty(aubrey1500)).toHaveAccessibleDescription(
      "Can't order — out of stock (strict)",
    );
  });

  it('under strict, over-stock is an error and Set to M fixes it', async () => {
    const user = setup('strict');
    const input = qty(holtz2023);
    await user.type(input, '8');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Over stock by 3 — max 5 (strict)')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Set to 5' }));
    expect(input).toHaveValue('5');
    expect(screen.getByText('Within stock')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /Set to/ }),
    ).not.toBeInTheDocument();
  });

  it('does not offer Set to under flexible', async () => {
    const user = setup('flexible');
    await user.type(qty(holtz2023), '8');
    expect(
      screen.queryByRole('button', { name: /Set to/ }),
    ).not.toBeInTheDocument();
  });
});

describe('WineSection row level colour', () => {
  it('has no tint until the wine is in the request, then follows the level', async () => {
    const user = setup('strict');
    const row = () => qty(holtz2023).closest('li');
    expect(row()).toHaveClass('border-transparent');
    await user.type(qty(holtz2023), '1');
    expect(row()).toHaveClass('border-success', 'bg-success-soft');
    await user.clear(qty(holtz2023));
    expect(row()).toHaveClass('border-warning', 'bg-warning-soft');
    await user.type(qty(holtz2023), '999');
    expect(row()).toHaveClass('border-danger', 'bg-danger-soft');
  });
});

describe('WineSection search', () => {
  function setupSearch(props: Parameters<typeof Harness>[0]) {
    render(<Harness {...props} />);
    return userEvent.setup();
  }
  const search = () => screen.getByLabelText('Search name or SKU');

  it('reports the trimmed text once typing stops for 300 ms', async () => {
    const onSearchChange = vi.fn();
    const user = setupSearch({ policy: 'strict', onSearchChange });
    await user.type(search(), ' pin ');
    expect(onSearchChange).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(onSearchChange).toHaveBeenCalledExactlyOnceWith('pin'),
    );
    expect(search()).toHaveValue(' pin ');
  });

  it('hints under 3 characters and drops the hint at 3', async () => {
    const user = setupSearch({ policy: 'strict' });
    await user.type(search(), 'pi');
    expect(
      screen.getByText('Type at least 3 characters to search.'),
    ).toBeVisible();
    await user.type(search(), 'n');
    expect(screen.queryByText(/Type at least 3/)).not.toBeInTheDocument();
  });

  it('does not report after the section unmounts', async () => {
    const onSearchChange = vi.fn();
    const user = setupSearch({ policy: 'strict', onSearchChange });
    await user.type(search(), 'pinot');
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(onSearchChange).not.toHaveBeenCalled();
  });

  it('shows the count of the wines on the page', () => {
    render(<Harness policy="strict" wines={winesFixture.slice(0, 3)} />);
    expect(screen.getByText('Showing 3 wines')).toBeVisible();
  });

  it('links to the next page only when there is one, and to the first only after the first', () => {
    const { rerender } = render(<Harness policy="strict" nextCursor="w9" />);
    expect(screen.getByRole('link', { name: 'Next 50' })).toHaveAttribute(
      'href',
      '/?cursor=w9',
    );
    expect(
      screen.queryByRole('link', { name: 'Back to first' }),
    ).not.toBeInTheDocument();
    rerender(<Harness policy="strict" cursor="w9" />);
    expect(
      screen.queryByRole('link', { name: 'Next 50' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to first' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('has no pager on a single first page', () => {
    render(<Harness policy="strict" />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('moves focus to the list once the page the pager opened shows', async () => {
    const scrollIntoView = vi.fn();
    const original = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
    onTestFinished(() => {
      window.HTMLElement.prototype.scrollIntoView = original;
    });
    const user = userEvent.setup();
    const { rerender } = render(<Harness policy="strict" nextCursor="w9" />);
    await user.click(screen.getByRole('link', { name: 'Next 50' }));
    rerender(<Harness policy="strict" cursor="w9" />);
    const list = screen.getByText(/^Showing/).parentElement;
    expect(list).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(list);
  });

  it('does not take focus when the page changes some other way', () => {
    const { rerender } = render(<Harness policy="strict" nextCursor="w9" />);
    rerender(<Harness policy="strict" cursor="w9" />);
    expect(screen.getByText(/^Showing/).parentElement).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });

  it('shows a way back instead of the list for a bad cursor', () => {
    render(<Harness policy="strict" wines={[]} cursor="gone" invalidCursor />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This page of wines is not available',
    );
    expect(screen.getByRole('link', { name: 'Back to first' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.queryByText('No wines to show.')).not.toBeInTheDocument();
  });

  it('keeps the input and its text while a new search loads', () => {
    render(<Harness policy="strict" query="pinot" isSearching />);
    expect(search()).toHaveValue('pinot');
    expect(search()).toBeEnabled();
    expect(screen.getByText('Updating wines…')).toBeVisible();
  });

  it('says no wines match and clears the search', async () => {
    const onSearchChange = vi.fn();
    const user = setupSearch({
      policy: 'strict',
      wines: [],
      query: 'zzz',
      onSearchChange,
    });
    expect(screen.getByText(/No wines match/)).toHaveTextContent('zzz');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onSearchChange).toHaveBeenCalledWith('');
    expect(search()).toHaveValue('');
  });

  it('shows a plain empty state when there is no search', () => {
    render(<Harness policy="strict" wines={[]} />);
    expect(screen.getByText('No wines to show.')).toBeVisible();
  });

  it('shows an inline error and keeps the search input', () => {
    render(<Harness policy="strict" wines={[]} hasError query="pinot" />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Wines could not be loaded.',
    );
    expect(search()).toHaveValue('pinot');
  });

  it('tabs from the search to the producer select, then to the first quantity', async () => {
    const user = setupSearch({ policy: 'strict' });
    await user.click(search());
    await user.tab();
    expect(screen.getByLabelText('Show')).toHaveFocus();
    await user.tab();
    expect(
      screen.getAllByRole('textbox', { name: /Quantity for/ })[0],
    ).toHaveFocus();
  });
});
