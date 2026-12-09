import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CustomerCombobox } from './CustomerCombobox';
import { customersFixture } from './testData';

const [bellavista, harbour] = customersFixture;
const fetchMock = vi.fn();

function renderCombobox(selected = null as typeof bellavista | null) {
  const onSelect = vi.fn();
  render(
    <>
      <label htmlFor="c">Customer</label>
      <CustomerCombobox
        id="c"
        aria-invalid={false}
        aria-describedby={undefined}
        selected={selected}
        onSelect={onSelect}
      />
    </>,
  );
  return { user: userEvent.setup(), onSelect };
}

const input = () => screen.getByRole('combobox', { name: 'Customer' });
const answer = (customers: unknown) =>
  fetchMock.mockResolvedValue(Response.json(customers));

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('CustomerCombobox', () => {
  it('starts collapsed and shows the chosen customer by name', () => {
    vi.stubGlobal('fetch', fetchMock);
    renderCombobox(bellavista);
    expect(input()).toHaveValue(bellavista.name);
    expect(input()).toHaveAttribute('aria-expanded', 'false');
    expect(input()).not.toHaveAttribute('aria-controls');
  });

  it('does not search under 3 characters and says so', async () => {
    vi.stubGlobal('fetch', fetchMock);
    const { user } = renderCombobox();
    await user.type(input(), 'ha');
    expect(screen.getByRole('status')).toHaveTextContent(
      /Type at least 3 characters/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('searches once after the debounce and lists name, contact and email', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([bellavista, harbour]);
    const { user } = renderCombobox();
    await user.type(input(), 'har');
    expect(fetchMock).not.toHaveBeenCalled();
    const options = await screen.findAllByRole('option');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/customers?q=har');
    expect(options[0]).toHaveTextContent(
      `${bellavista.name}${bellavista.contactName} · ${bellavista.email}`,
    );
    expect(input()).toHaveAttribute('aria-expanded', 'true');
    expect(input()).toHaveAttribute(
      'aria-controls',
      screen.getByRole('listbox').id,
    );
  });

  it('moves with the arrow keys, stops at the ends and picks with Enter', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([bellavista, harbour]);
    const { user, onSelect } = renderCombobox();
    await user.type(input(), 'har');
    const options = await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveAttribute('aria-activedescendant', options[0].id);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(input()).toHaveAttribute('aria-activedescendant', options[1].id);
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(input()).toHaveAttribute('aria-activedescendant', options[0].id);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(harbour);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input()).toHaveFocus();
  });

  it('picks with a click', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([bellavista]);
    const { user, onSelect } = renderCombobox();
    await user.type(input(), 'bel');
    await user.click(await screen.findByRole('option'));
    expect(onSelect).toHaveBeenCalledWith(bellavista);
  });

  it('does not pick on Enter without an active option', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([bellavista]);
    const { user, onSelect } = renderCombobox();
    await user.type(input(), 'bel');
    await screen.findByRole('option');
    await user.keyboard('{Enter}');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('closes with Escape and keeps what was typed', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([bellavista]);
    const { user } = renderCombobox();
    await user.type(input(), 'bel');
    await screen.findByRole('option');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input()).toHaveAttribute('aria-expanded', 'false');
    expect(input()).toHaveValue('bel');
  });

  it('puts the chosen name back on blur without a new pick', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([harbour]);
    const { user } = renderCombobox(bellavista);
    await user.clear(input());
    await user.type(input(), 'har');
    await screen.findByRole('option');
    await user.tab();
    expect(input()).toHaveValue(bellavista.name);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows a no-match message', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([]);
    const { user } = renderCombobox();
    await user.type(input(), 'zzz');
    await screen.findByText('No customers match.', {
      selector: 'p:not([role])',
    });
    expect(screen.getByRole('status')).toHaveTextContent('No customers match.');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows a loading message until the answer arrives', async () => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReturnValue(new Promise(() => {}));
    const { user } = renderCombobox();
    await user.type(input(), 'har');
    expect(screen.getByRole('status')).toHaveTextContent('Searching…');
  });

  it.each([
    [
      'a failed response',
      () => fetchMock.mockResolvedValue(new Response('', { status: 502 })),
    ],
    [
      'a network error',
      () => fetchMock.mockRejectedValue(new Error('offline')),
    ],
  ])('shows an error message for %s', async (_case, fail) => {
    vi.stubGlobal('fetch', fetchMock);
    fail();
    const { user } = renderCombobox();
    await user.type(input(), 'har');
    await screen.findByText(/Could not search customers/, {
      selector: 'p:not([role])',
    });
  });

  it('sends the user to /login when the session ended (401)', async () => {
    const location = { href: '/' };
    vi.stubGlobal('location', location);
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));
    const { user } = renderCombobox();
    await user.type(input(), 'har');
    await waitFor(() => expect(location.href).toBe('/login'));
  });

  it('announces the outcome in a status region', async () => {
    vi.stubGlobal('fetch', fetchMock);
    answer([bellavista, harbour]);
    const { user } = renderCombobox();
    await user.type(input(), 'har');
    await screen.findAllByRole('option');
    expect(screen.getByRole('status')).toHaveTextContent('2 customers found.');
  });
});
