import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getCurrentUser } from './api';
import { UserMenu } from './UserMenu';

vi.mock('./api', () => ({ getCurrentUser: vi.fn() }));
vi.mock('./actions', () => ({ signOut: vi.fn() }));

const user = {
  id: 'c1000000-0000-4000-8000-000000000001',
  email: 'marta@vintner.example',
  name: 'Marta Lindqvist',
  salesRepId: null,
};

describe('UserMenu', () => {
  it.each([
    ['sales_rep', 'Sales rep'],
    ['admin', 'Admin'],
  ] as const)(
    'shows the name and the %s role with a sign-out button',
    async (role, label) => {
      vi.mocked(getCurrentUser).mockResolvedValue({ ...user, role });
      render(await UserMenu());
      expect(screen.getByText(/Marta Lindqvist/)).toBeInTheDocument();
      expect(screen.getByText(`(${label})`)).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Sign out' }),
      ).toBeInTheDocument();
    },
  );
});
