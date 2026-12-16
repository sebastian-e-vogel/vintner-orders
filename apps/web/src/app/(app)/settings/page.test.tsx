import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getCurrentUser } from '@/features/auth/api';
import SettingsPage from './page';

vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/features/auth/api', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/features/requests/api', () => ({
  getSavedRequestCount: async () => 3,
}));
vi.mock('@/features/settings/api', () => ({
  getInventoryPolicy: async () => ({
    policy: 'strict',
    changedAt: '2026-11-02T14:30:00.000Z',
  }),
}));
vi.mock('@/features/settings/actions', () => ({
  saveInventoryPolicy: vi.fn(),
}));

const user = (role: 'admin' | 'sales_rep') => ({
  id: 'u1',
  name: 'Someone',
  email: 'someone@vintner.example',
  role,
  salesRepId: null,
});

async function renderAs(role: 'admin' | 'sales_rep') {
  vi.mocked(getCurrentUser).mockResolvedValue(user(role));
  render(await SettingsPage());
}

describe('Settings page', () => {
  it('gives an admin the form', async () => {
    await renderAs('admin');
    expect(screen.getByRole('radio', { name: /Flexible/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /in use/ })).toBeVisible();
    expect(screen.getByText(/One setting for the whole company/)).toBeVisible();
  });

  it('gives a rep the policy read-only with a note', async () => {
    await renderAs('sales_rep');
    expect(screen.getByText('Current policy:')).toBeVisible();
    expect(screen.getByText(/Only admins can change/)).toBeVisible();
    expect(screen.getByText(/One setting for the whole company/)).toBeVisible();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
