import 'server-only';

import { AsyncLocalStorage } from 'node:async_hooks';
import { errorResponseSchema } from '@vintner/contracts';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE } from './session';

// Server-only (see ADR 0006): the only place that reads API_URL and the only
// place that forwards the session cookie, so every server-side call carries it.
export async function apiRequest(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    throw new Error(
      'API_URL is not set. Copy apps/web/.env.example to apps/web/.env.local.',
    );
  }
  const headers = new Headers(init?.headers);
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) headers.set('Cookie', `${SESSION_COOKIE}=${token}`);
  return fetch(`${apiUrl}${path}`, { ...init, headers, cache: 'no-store' });
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    path: string,
    // The API's own `message`, when its error body has one.
    readonly apiMessage?: string,
  ) {
    super(
      `API request failed: ${status} ${path}${apiMessage ? `: ${apiMessage}` : ''}`,
    );
  }
}

async function apiMessage(response: Response) {
  try {
    return errorResponseSchema.parse(await response.json()).message;
  } catch {
    return undefined;
  }
}

const routeHandlerContext = new AsyncLocalStorage<true>();

// withSession runs handlers inside this, so a 401 throws there and never redirects.
export const inRouteHandler = <T>(fn: () => T) =>
  routeHandlerContext.run(true, fn);

type ApiFetchOptions = {
  // 'redirect' sends the user to /login; the login page uses 'throw' to show the form.
  // Inside withSession a 401 always throws, whatever this says.
  onUnauthorized?: 'redirect' | 'throw';
};

export async function apiFetch<T>(
  path: string,
  schema: { parse: (data: unknown) => T },
  init?: RequestInit,
  { onUnauthorized = 'redirect' }: ApiFetchOptions = {},
): Promise<T> {
  const response = await apiRequest(path, init);
  if (!response.ok) {
    if (
      response.status === 401 &&
      onUnauthorized === 'redirect' &&
      !routeHandlerContext.getStore()
    ) {
      redirect('/login');
    }
    throw new ApiError(response.status, path, await apiMessage(response));
  }
  return schema.parse(await response.json());
}
