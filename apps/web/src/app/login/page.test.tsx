import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch } from '@/lib/api';
import LoginPage from './page';

const { cookieStore, redirect } = vi.hoisted(() => ({
  cookieStore: { has: vi.fn() },
  redirect: vi.fn(),
}));

vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/lib/api', () => ({
  apiFetch: vi.fn(),
  ApiError: class extends Error {
    constructor(readonly status: number) {
      super(`status ${status}`);
    }
  },
}));
vi.mock('@/features/auth/actions', () => ({ signIn: vi.fn() }));

async function renderPage() {
  render(await LoginPage());
}

describe('login page', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    cookieStore.has.mockReturnValue(true);
  });

  it('shows the app name and the sign-in form without navigation', async () => {
    cookieStore.has.mockReturnValue(false);
    await renderPage();
    expect(
      screen.getByRole('heading', { name: 'Vintner Orders' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('makes no API call without a session cookie', async () => {
    cookieStore.has.mockReturnValue(false);
    await renderPage();
    expect(apiFetch).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('redirects to / when the API accepts the session', async () => {
    vi.mocked(apiFetch).mockResolvedValue({});
    await renderPage();
    expect(redirect).toHaveBeenCalledWith('/');
  });

  it('shows the form when the API answers 401', async () => {
    vi.mocked(apiFetch).mockRejectedValue(new ApiError(401, '/auth/me'));
    await renderPage();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('shows the form when the API fails or cannot be reached', async () => {
    vi.mocked(apiFetch).mockRejectedValue(new TypeError('fetch failed'));
    await renderPage();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
  });
});
