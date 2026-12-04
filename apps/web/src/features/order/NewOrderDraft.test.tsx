import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Customer, LastTime } from '@vintner/contracts';
import { customersFixture, producersFixture, winesFixture } from './testData';
import type { InventoryPolicy } from '@/lib/inventoryPolicy';
import { NewOrderDraft } from './NewOrderDraft';

const replace = vi.fn();
const scrollIntoView = vi.fn();
// jsdom has neither; reduced motion is off unless a test turns it on.
const matchMedia = vi.fn(() => ({ matches: false }));
Element.prototype.scrollIntoView = scrollIntoView;
window.matchMedia = matchMedia as never;
let currentSearch = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(currentSearch),
}));

beforeEach(() => {
  replace.mockClear();
  scrollIntoView.mockClear();
});

const [bellavista, harbour, lindqvist] = customersFixture;

const lastTimeItem = (wineId: string, quantity: number) => ({
  wine: winesFixture.find(({ id }) => id === wineId)!,
  quantity,
});
const lastTimeByCustomer: Record<string, LastTime> = {
  [bellavista.id]: {
    kind: 'order',
    at: '2026-11-10T14:40:00.000Z',
    salesRepName: 'Sofia Alvarez',
    items: [
      lastTimeItem('wine_08', 12),
      lastTimeItem('wine_09', 24),
      lastTimeItem('wine_14', 6),
      lastTimeItem('wine_06', 3),
    ],
  },
  [harbour.id]: {
    kind: 'request',
    at: '2026-11-17T11:20:00.000Z',
    contactName: 'Priya Nair',
    items: [lastTimeItem('wine_10', 12), lastTimeItem('wine_13', 6)],
  },
};

const customerOf = (id: string) =>
  customersFixture.find((customer) => customer.id === id) ?? null;

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const q = new URL(url, 'http://localhost').searchParams.get('q') ?? '';
      return Response.json(
        customersFixture.filter(({ name }) =>
          name.toLowerCase().includes(q.toLowerCase()),
        ),
      );
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

async function pickCustomer(
  user: ReturnType<typeof userEvent.setup>,
  customer: Customer,
) {
  await user.clear(screen.getByLabelText('Customer'));
  await user.type(screen.getByLabelText('Customer'), customer.name.slice(0, 5));
  await user.click(
    await screen.findByRole('option', { name: new RegExp(customer.name) }),
  );
}

function renderCaller(customerId = '', policy: InventoryPolicy = 'strict') {
  const view = render(
    <NewOrderDraft
      customer={customerOf(customerId)}
      wines={winesFixture}
      producers={producersFixture}
      producer=""
      query=""
      winesFailed={false}
      recentWines={[]}
      policy={policy}
      lastTime={lastTimeByCustomer[customerId] ?? null}
    />,
  );
  const rerenderWith = (id: string) =>
    view.rerender(
      <NewOrderDraft
        customer={customerOf(id)}
        wines={winesFixture}
        producers={producersFixture}
        producer=""
        query=""
        winesFailed={false}
        recentWines={[]}
        policy={policy}
        lastTime={lastTimeByCustomer[id] ?? null}
      />,
    );
  return { user: userEvent.setup(), rerenderWith };
}

const nameField = () => screen.getByLabelText('Caller name');
const phoneField = () => screen.getByLabelText('Caller phone');

describe('NewOrderDraft', () => {
  it('puts the chosen customer in the URL without scrolling', async () => {
    const { user } = renderCaller();
    await pickCustomer(user, harbour);
    expect(replace).toHaveBeenCalledWith(`/?customer=${harbour.id}`, {
      scroll: false,
    });
  });

  it('shows the chosen customer in the input and keeps the draft when the caller changes', async () => {
    const { user, rerenderWith } = renderCaller(bellavista.id);
    expect(screen.getByLabelText('Customer')).toHaveValue(bellavista.name);
    await user.type(screen.getByLabelText(/Note for the reviewer/), 'Gift');
    await pickCustomer(user, harbour);
    rerenderWith(harbour.id);
    expect(screen.getByLabelText('Customer')).toHaveValue(harbour.name);
    expect(screen.getByLabelText(/Note for the reviewer/)).toHaveValue('Gift');
  });

  it('fills both fields from the button and then shows the note', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(screen.getByRole('button', { name: 'Use usual contact' }));
    expect(nameField()).toHaveValue(bellavista.contactName);
    expect(phoneField()).toHaveValue(bellavista.phone);
    expect(screen.getByText('✓ Using usual contact')).toBeVisible();
  });

  it('clears both fields when both hold the previous usual contact', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(screen.getByRole('button', { name: 'Use usual contact' }));
    await pickCustomer(user, harbour);
    expect(nameField()).toHaveValue('');
    expect(phoneField()).toHaveValue('');
  });

  it('keeps values the rep typed on customer change', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.type(nameField(), 'Someone Else');
    await user.type(phoneField(), '5551234567');
    await pickCustomer(user, harbour);
    expect(nameField()).toHaveValue('Someone Else');
    expect(phoneField()).toHaveValue('5551234567');
  });

  it('keeps both fields when only one matches the previous usual contact', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.type(nameField(), bellavista.contactName);
    await user.type(phoneField(), '5551234567');
    await pickCustomer(user, harbour);
    expect(nameField()).toHaveValue(bellavista.contactName);
    expect(phoneField()).toHaveValue('5551234567');
  });

  it('shows the new usual contact once the URL selects another customer', async () => {
    const { rerenderWith } = renderCaller(bellavista.id);
    rerenderWith(harbour.id);
    expect(screen.getByText(harbour.contactName)).toBeVisible();
  });
});

const qty = (name: RegExp) => screen.getByRole('textbox', { name });
const catalogStatus = () => screen.getAllByRole('status').at(-1)!;

describe('NewOrderDraft last time', () => {
  it('shows no card until a customer is selected', () => {
    renderCaller();
    expect(screen.queryByText('Last time')).not.toBeInTheDocument();
  });

  it('shows the latest pending request for a customer', () => {
    renderCaller(harbour.id);
    expect(screen.getByText('Saved request · pending review')).toBeVisible();
  });

  it('shows the empty state for a customer without history', () => {
    renderCaller(lindqvist.id);
    expect(
      screen.getByText(/No previous orders or saved requests for Lindqvist/),
    ).toBeVisible();
  });

  it('adds one wine without a quantity, announces it and goes to its quantity', async () => {
    const { user } = renderCaller(bellavista.id);
    const add = screen.getByRole('button', { name: /^Add .*Brunello.*2020/ });
    await user.click(add);
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveValue('');
    expect(screen.getAllByText('Enter a quantity')[0]).toHaveClass(
      'text-foreground',
    );
    expect(catalogStatus()).toHaveTextContent(
      'Added Bellerive Brunello di Montalcino 2020, 750 ml. Type the quantity.',
    );
    expect(screen.getByText('In request', { selector: 'span' })).toBeVisible();
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      behavior: 'smooth',
    });
  });

  it('clicking a last-time card already in the request goes to its row without a message', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(
      screen.getByRole('button', { name: /^Add .*Brunello.*2020/ }),
    );
    await user.click(screen.getByLabelText('Show'));
    await user.click(
      screen.getByRole('button', { name: /^Go to .*Brunello.*2020/ }),
    );
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveFocus();
    expect(catalogStatus()).toBeEmptyDOMElement();
  });

  it('goes to the first wine "Add all" added and highlights every row it touched', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(screen.getByRole('button', { name: 'Add 3 wines' }));
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveFocus();
    const highlighted = screen
      .getAllByRole('textbox', { name: /^Quantity for/ })
      .filter((input) =>
        input.closest('li')?.className.includes('animate-row-highlight'),
      );
    expect(highlighted).toHaveLength(3);
  });

  it('also goes through a last-time wine that was already in the request', async () => {
    const { user } = renderCaller(bellavista.id, 'flexible');
    await user.type(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
      '7',
    );
    await user.click(screen.getByRole('button', { name: 'Add 3 wines' }));
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveFocus();
    const highlighted = screen
      .getAllByRole('textbox', { name: /^Quantity for/ })
      .filter((input) =>
        input.closest('li')?.className.includes('animate-row-highlight'),
      );
    expect(highlighted).toHaveLength(4);
  });

  it('adds all under strict, skipping the blocked and missing wines', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(screen.getByRole('button', { name: 'Add 3 wines' }));
    expect(catalogStatus()).toHaveTextContent(
      "Added 3 wines from last time. Type the quantities. 1 can't be added.",
    );
    expect(
      screen.getByRole('button', { name: 'Nothing more to add' }),
    ).toBeDisabled();
  });

  it('adds all under flexible, including the out-of-stock wine', async () => {
    const { user } = renderCaller(bellavista.id, 'flexible');
    await user.click(screen.getByRole('button', { name: 'Add all 4 wines' }));
    expect(catalogStatus()).toHaveTextContent(
      'Added 4 wines from last time. Type the quantities.',
    );
  });

  it('mentions wines that were already in the request, and keeps their quantity', async () => {
    const { user } = renderCaller(bellavista.id, 'flexible');
    const input = qty(/Quantity for Bellerive Brunello di Montalcino 2020/);
    await user.type(input, '7');
    await user.click(screen.getByRole('button', { name: 'Add 3 wines' }));
    expect(input).toHaveValue('7');
    expect(catalogStatus()).toHaveTextContent(
      'Added 3 wines from last time. Type the quantities. 1 already in the request.',
    );
  });

  it('keeps only the latest message', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(screen.getByRole('button', { name: 'Add 3 wines' }));
    await user.click(screen.getAllByRole('button', { name: /Last time: / })[0]);
    expect(catalogStatus()).toHaveTextContent(/Added 3 wines/);
    expect(screen.getAllByText(/^Added \d+ wines?/)).toHaveLength(1);
  });

  it('the Last time hint sets the quantity and adds the line', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(
      screen.getByRole('button', {
        name: /Last time: 12 for Bellerive Brunello di Montalcino 2020/,
      }),
    );
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveValue('12');
    expect(document.getElementById('status-wine_08')).toHaveTextContent(
      'Within stock',
    );
  });

  it('hides the hint on a strict-blocked row but shows it under flexible', () => {
    renderCaller(bellavista.id, 'strict');
    expect(
      screen.queryByRole('button', { name: /Last time: 3 for .*Aubrey/ }),
    ).not.toBeInTheDocument();
  });

  it('shows the hint for the out-of-stock wine under flexible', () => {
    renderCaller(bellavista.id, 'flexible');
    expect(
      screen.getByRole('button', { name: /Last time: 3 for Domaine Aubrey/ }),
    ).toBeVisible();
  });

  it('shows a hint only for wines in last time, and not for the strict-blocked one', () => {
    renderCaller(bellavista.id);
    expect(
      screen.getAllByRole('button', { name: /^Last time: / }),
    ).toHaveLength(3);
  });
});

describe('NewOrderDraft recent wines', () => {
  const brunello = winesFixture.find(({ id }) => id === 'wine_08')!;

  function renderRecent() {
    render(
      <NewOrderDraft
        customer={null}
        wines={winesFixture}
        producers={producersFixture}
        producer=""
        query=""
        winesFailed={false}
        recentWines={[brunello]}
        policy="strict"
        lastTime={null}
      />,
    );
    return userEvent.setup();
  }

  const rowOf = (input: HTMLElement) => input.closest('li')!;

  it('goes to a picked wine without adding a line, then typing adds it', async () => {
    const user = renderRecent();
    await user.click(
      screen.getByRole('button', { name: /^Enter quantity for/ }),
    );
    const input = qty(/Quantity for Bellerive Brunello di Montalcino 2020/);
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
    expect(rowOf(input)).toHaveClass('animate-row-highlight-b');
    expect(rowOf(input)).toHaveClass('motion-reduce:animate-none');
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      behavior: 'smooth',
    });
    expect(
      screen.getByRole('button', { name: /^Enter quantity for/ }),
    ).toBeVisible();
    expect(screen.queryByText('Enter a quantity')).not.toBeInTheDocument();
    expect(catalogStatus()).toHaveTextContent(
      'Type the quantity for Bellerive Brunello di Montalcino 2020, 750 ml.',
    );
    await user.keyboard('7');
    expect(input).toHaveValue('7');
    expect(
      screen.getByRole('button', { name: /already in this request$/ }),
    ).toBeVisible();
  });

  it('moves to a wine already in the request without a message', async () => {
    const user = renderRecent();
    const input = qty(/Quantity for Bellerive Brunello di Montalcino 2020/);
    await user.type(input, '7');
    await user.click(screen.getByRole('combobox', { name: 'Show' }));
    await user.click(
      screen.getByRole('button', { name: /already in this request$/ }),
    );
    expect(input).toHaveFocus();
    expect(input).toHaveValue('7');
    expect(catalogStatus()).toBeEmptyDOMElement();
  });

  it('restarts the highlight when the same wine is picked again', async () => {
    const user = renderRecent();
    const chip = () =>
      screen.getByRole('button', { name: /Brunello.*(Enter|already)|^Enter/ });
    await user.click(chip());
    const row = rowOf(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    );
    expect(row).toHaveClass('animate-row-highlight-b');
    await user.click(chip());
    expect(row).toHaveClass('animate-row-highlight-a');
    await user.click(chip());
    expect(row).toHaveClass('animate-row-highlight-b');
  });

  it('instant scroll under reduced motion', async () => {
    matchMedia.mockReturnValueOnce({ matches: true });
    const user = renderRecent();
    await user.click(
      screen.getByRole('button', { name: /^Enter quantity for/ }),
    );
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      behavior: 'instant',
    });
  });

  it('does not move when the wine is out of stock under strict, and says why', async () => {
    const outOfStock = winesFixture.find(({ available }) => available === 0)!;
    render(
      <NewOrderDraft
        customer={null}
        wines={winesFixture}
        producers={producersFixture}
        producer=""
        query=""
        winesFailed={false}
        recentWines={[outOfStock]}
        policy="strict"
        lastTime={null}
      />,
    );
    const user = userEvent.setup();
    const chip = screen.getByRole('button', {
      name: /can't add under strict policy$/,
    });
    await user.click(chip);
    expect(chip).toHaveFocus();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(catalogStatus()).toHaveTextContent(/can't be added/);
    expect(screen.queryByText(/Type the quantity for/)).not.toBeInTheDocument();
  });
});

describe('NewOrderDraft request panel', () => {
  const panel = () =>
    screen.getByRole('complementary', { name: 'This request' });

  it('shows an added wine once, and removing it clears the row, moves focus nowhere and leaves no message', async () => {
    const { user } = renderCaller(bellavista.id);
    const add = screen.getByRole('button', { name: /^Add .*Brunello.*2020/ });
    await user.click(add);
    expect(
      within(panel()).getAllByRole('button', {
        name: /Brunello.*Go to its row/,
      }),
    ).toHaveLength(1);

    await user.type(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
      '3',
    );
    await user.click(
      within(panel()).getByRole('button', { name: /^Remove .*Brunello/ }),
    );
    expect(within(panel()).queryByRole('list')).not.toBeInTheDocument();
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveValue('');
    expect(screen.getByLabelText('Show')).not.toHaveFocus();
    expect(catalogStatus()).toBeEmptyDOMElement();
    expect(
      within(panel()).queryByRole('button', { name: /Undo/ }),
    ).not.toBeInTheDocument();
  });

  it('a panel line focuses its wine and leaves the URL alone', async () => {
    const { user } = renderCaller(bellavista.id);
    await user.click(
      screen.getByRole('button', { name: /^Add .*Brunello.*2020/ }),
    );
    await user.click(
      within(panel()).getByRole('button', { name: /Brunello.*Go to its row/ }),
    );
    expect(
      qty(/Quantity for Bellerive Brunello di Montalcino 2020/),
    ).toHaveFocus();
    expect(window.location.hash).toBe('');
    expect(replace).not.toHaveBeenCalled();
  });

  it('names the chosen customer in the panel', () => {
    renderCaller(bellavista.id);
    expect(within(panel()).getByText(bellavista.name)).toBeVisible();
  });
});

describe('NewOrderDraft search', () => {
  const brunello = winesFixture.find(({ id }) => id === 'wine_08')!;
  const others = winesFixture.filter(({ id }) => id !== 'wine_08');

  afterEach(() => {
    currentSearch = '';
  });

  function renderSearch(props: {
    customer?: Customer;
    wines?: typeof winesFixture;
    query?: string;
    sku?: string;
    producer?: string;
    nextCursor?: string | null;
  }) {
    const view = render(
      <NewOrderDraft
        customer={props.customer ?? null}
        wines={props.wines ?? winesFixture}
        nextCursor={props.nextCursor}
        producers={producersFixture}
        producer={props.producer ?? ''}
        query={props.query ?? ''}
        sku={props.sku}
        winesFailed={false}
        recentWines={[brunello]}
        policy="strict"
        lastTime={null}
      />,
    );
    return {
      view,
      user: userEvent.setup(),
    };
  }
  const search = () => screen.getByLabelText('Search name or SKU');

  it('puts q in the URL after the debounce, keeping the customer, without scrolling', async () => {
    currentSearch = `customer=${harbour.id}`;
    const { user } = renderSearch({ customer: harbour });
    await user.type(search(), ' pinot ');
    expect(replace).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith(
        `/?customer=${harbour.id}&q=pinot`,
        { scroll: false },
      ),
    );
  });

  it('removes q under 3 characters', async () => {
    currentSearch = 'q=pinot';
    const { user } = renderSearch({ query: 'pinot' });
    await user.clear(search());
    await user.type(search(), 'pi');
    await waitFor(() =>
      expect(replace).toHaveBeenLastCalledWith('/', { scroll: false }),
    );
  });

  it('does not navigate when a short search changes nothing in the URL', async () => {
    const { user } = renderSearch({});
    await user.type(search(), 'pi');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(replace).not.toHaveBeenCalled();
  });

  it('keeps a customer that arrives in the URL while the search is waiting', async () => {
    const { user, view } = renderSearch({});
    await user.type(search(), 'pinot');
    currentSearch = `customer=${harbour.id}`;
    view.rerender(
      <NewOrderDraft
        customer={harbour}
        wines={winesFixture}
        producers={producersFixture}
        producer=""
        query=""
        winesFailed={false}
        recentWines={[brunello]}
        policy="strict"
        lastTime={null}
      />,
    );
    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith(
        `/?customer=${harbour.id}&q=pinot`,
        { scroll: false },
      ),
    );
  });

  it('keeps q when the customer changes', async () => {
    currentSearch = 'q=pinot';
    const { user } = renderSearch({ query: 'pinot' });
    await pickCustomer(user, harbour);
    expect(replace).toHaveBeenCalledWith(`/?q=pinot&customer=${harbour.id}`, {
      scroll: false,
    });
  });

  it('keeps the draft lines and notes when the wines on the page change', async () => {
    const { user, view } = renderSearch({});
    await user.type(screen.getByLabelText(/Note for the reviewer/), 'Gift');
    await user.type(
      screen.getByRole('textbox', {
        name: /Quantity for Bellerive Brunello di Montalcino 2020, 750 ml/,
      }),
      '6',
    );
    view.rerender(
      <NewOrderDraft
        customer={null}
        wines={others}
        producers={producersFixture}
        producer=""
        query="riesling"
        winesFailed={false}
        recentWines={[brunello]}
        policy="strict"
        lastTime={null}
      />,
    );
    const panel = screen.getByRole('complementary', { name: 'This request' });
    expect(panel).toHaveTextContent('Brunello');
    expect(screen.getByLabelText(/Note for the reviewer/)).toHaveValue('Gift');
    expect(search()).toHaveValue('');
  });

  it('opens an off-page recent wine through ?sku=, keeping only the customer', async () => {
    currentSearch = `customer=${harbour.id}&q=riesling&producer=Bellerive&cursor=w9`;
    const { user } = renderSearch({ customer: harbour, wines: others });
    await user.click(
      screen.getByRole('button', { name: new RegExp(brunello.name) }),
    );
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      `/?customer=${harbour.id}&sku=${brunello.sku}`,
      { scroll: false },
    );
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('focuses the quantity once the off-page wine renders, and keeps the draft', async () => {
    const { user, view } = renderSearch({ wines: others });
    await user.type(screen.getByLabelText(/Note for the reviewer/), 'Gift');
    await user.click(
      screen.getByRole('button', { name: new RegExp(brunello.name) }),
    );
    view.rerender(
      <NewOrderDraft
        customer={null}
        wines={[brunello]}
        producers={producersFixture}
        producer=""
        query=""
        sku={brunello.sku}
        winesFailed={false}
        recentWines={[brunello]}
        policy="strict"
        lastTime={null}
      />,
    );
    const quantity = screen.getByRole('textbox', {
      name: /Quantity for Bellerive Brunello di Montalcino 2020, 750 ml/,
    });
    await waitFor(() => expect(quantity).toHaveFocus());
    expect(screen.getByText(`Showing ${brunello.sku}`)).toBeVisible();
    expect(screen.getByLabelText(/Note for the reviewer/)).toHaveValue('Gift');
  });

  it('does not navigate when the wine is on the page', async () => {
    const { user } = renderSearch({});
    await user.click(
      screen.getByRole('button', { name: new RegExp(brunello.name) }),
    );
    expect(replace).not.toHaveBeenCalled();
    expect(
      screen.getByRole('textbox', {
        name: /Quantity for Bellerive Brunello di Montalcino 2020, 750 ml/,
      }),
    ).toHaveFocus();
  });

  it('uses the first wine for ?sku= when a last-time jump has wines off the page', async () => {
    currentSearch = `customer=${bellavista.id}`;
    const onPage = winesFixture.filter(({ id }) => id !== 'wine_09');
    render(
      <NewOrderDraft
        customer={bellavista}
        wines={onPage}
        producers={producersFixture}
        producer=""
        query=""
        winesFailed={false}
        recentWines={[]}
        policy="strict"
        lastTime={lastTimeByCustomer[bellavista.id]}
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: /^Add (all )?\d+ wines$/ }),
    );
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      `/?customer=${bellavista.id}&sku=${
        winesFixture.find(({ id }) => id === 'wine_08')!.sku
      }`,
      { scroll: false },
    );
  });

  it('removes ?sku= with Show all wines, keeping the customer', async () => {
    currentSearch = `customer=${harbour.id}&sku=${brunello.sku}`;
    const { user } = renderSearch({
      customer: harbour,
      wines: [brunello],
      sku: brunello.sku,
    });
    await user.click(screen.getByRole('button', { name: 'Show all wines' }));
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      `/?customer=${harbour.id}`,
      { scroll: false },
    );
  });

  it('drops sku when the producer changes', async () => {
    currentSearch = `sku=${brunello.sku}`;
    const { user } = renderSearch({ wines: [brunello], sku: brunello.sku });
    await user.selectOptions(screen.getByLabelText('Show'), 'Domaine Aubert');
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      '/?producer=Domaine+Aubert',
      { scroll: false },
    );
  });

  it('puts the picked producer in the URL, keeping the other params', async () => {
    currentSearch = `customer=${harbour.id}&q=pinot`;
    const { user } = renderSearch({ customer: harbour, query: 'pinot' });
    await user.selectOptions(screen.getByLabelText('Show'), 'Domaine Aubert');
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      `/?customer=${harbour.id}&q=pinot&producer=Domaine+Aubert`,
      { scroll: false },
    );
  });

  it('drops the cursor when the producer changes', async () => {
    currentSearch = 'cursor=w9&producer=Bellerive';
    const { user } = renderSearch({ producer: 'Bellerive' });
    await user.selectOptions(screen.getByLabelText('Show'), 'Domaine Aubert');
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      '/?producer=Domaine+Aubert',
      { scroll: false },
    );
  });

  it('drops the cursor when the search changes', async () => {
    currentSearch = 'cursor=w9';
    const { user } = renderSearch({});
    await user.type(search(), 'pinot');
    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith('/?q=pinot', {
        scroll: false,
      }),
    );
  });

  it('builds the page links from the URL, keeping q, producer and the customer', () => {
    currentSearch = `customer=${harbour.id}&q=pinot&cursor=w1`;
    renderSearch({ customer: harbour, query: 'pinot', nextCursor: 'w2' });
    expect(screen.getByRole('link', { name: 'Next 50' })).toHaveAttribute(
      'href',
      `/?customer=${harbour.id}&q=pinot&cursor=w2`,
    );
    expect(screen.getByRole('link', { name: 'Back to first' })).toHaveAttribute(
      'href',
      `/?customer=${harbour.id}&q=pinot`,
    );
  });

  it('removes producer for All producers', async () => {
    currentSearch = 'producer=Bellerive';
    const { user } = renderSearch({ producer: 'Bellerive' });
    expect(screen.getByLabelText('Show')).toHaveValue('Bellerive');
    await user.selectOptions(screen.getByLabelText('Show'), '');
    expect(replace).toHaveBeenCalledExactlyOnceWith('/', { scroll: false });
  });

  it('keeps the draft lines and notes when the producer changes', async () => {
    const { user, view } = renderSearch({});
    await user.type(screen.getByLabelText(/Note for the reviewer/), 'Gift');
    await user.type(
      screen.getByRole('textbox', {
        name: /Quantity for Bellerive Brunello di Montalcino 2020, 750 ml/,
      }),
      '6',
    );
    view.rerender(
      <NewOrderDraft
        customer={null}
        wines={others}
        producers={producersFixture}
        producer="Domaine Aubert"
        query=""
        winesFailed={false}
        recentWines={[brunello]}
        policy="strict"
        lastTime={null}
      />,
    );
    expect(screen.getByLabelText('Show')).toHaveValue('Domaine Aubert');
    expect(
      screen.getByRole('complementary', { name: 'This request' }),
    ).toHaveTextContent('Brunello');
    expect(screen.getByLabelText(/Note for the reviewer/)).toHaveValue('Gift');
  });

  it('does not replay an old move when the producer changes later', async () => {
    const { user, view } = renderSearch({});
    const rerender = (wines: typeof winesFixture, producer: string) =>
      view.rerender(
        <NewOrderDraft
          customer={null}
          wines={wines}
          producers={producersFixture}
          producer={producer}
          query=""
          winesFailed={false}
          recentWines={[brunello]}
          policy="strict"
          lastTime={null}
        />,
      );
    await user.click(
      screen.getByRole('button', { name: /^Enter quantity for/ }),
    );
    await user.selectOptions(screen.getByLabelText('Show'), 'Domaine Aubert');
    rerender(others, 'Domaine Aubert');
    rerender(winesFixture, '');
    expect(
      screen.getByRole('textbox', {
        name: /Quantity for Bellerive Brunello di Montalcino 2020, 750 ml/,
      }),
    ).not.toHaveFocus();
  });

  it('opens a recent wine hidden by the producer filter through ?sku=, dropping the producer', async () => {
    currentSearch = 'producer=Domaine+Aubert';
    const { user } = renderSearch({
      wines: others,
      producer: 'Domaine Aubert',
    });
    await user.click(
      screen.getByRole('button', { name: new RegExp(brunello.name) }),
    );
    expect(replace).toHaveBeenCalledExactlyOnceWith(`/?sku=${brunello.sku}`, {
      scroll: false,
    });
  });
});
