import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

vi.mock('@/features/auth/actions', () => ({ signIn: vi.fn() }));

describe('login page', () => {
  it('shows the app name and the sign-in form without navigation', () => {
    render(<LoginPage />);
    expect(
      screen.getByRole('heading', { name: 'Vintner Orders' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
