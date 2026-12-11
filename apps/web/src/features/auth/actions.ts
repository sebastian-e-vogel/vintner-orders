'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { currentUserSchema, signInBodySchema } from '@vintner/contracts';
import { apiRequest } from '@/lib/api';
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  tokenFromSetCookie,
} from '@/lib/session';
import { type SignInState, validateSignIn } from './signInState';

// A Server Action is a public POST endpoint, so the input is validated here too.
export async function signIn(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const invalid = validateSignIn(formData);
  if (invalid) return invalid;
  const email = String(formData.get('email'));
  const failed = (
    reason: 'invalid_credentials' | 'too_many_attempts' | 'failed',
  ) => ({ status: 'error', email, reason }) as const;

  const body = signInBodySchema.parse({
    email,
    password: formData.get('password'),
  });
  let token: string | null;
  try {
    const response = await apiRequest('/auth/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.status === 401) return failed('invalid_credentials');
    if (response.status === 429) return failed('too_many_attempts');
    if (!response.ok) return failed('failed');
    currentUserSchema.parse(await response.json());
    token = tokenFromSetCookie(response.headers);
  } catch {
    return failed('failed');
  }
  if (!token) return failed('failed');

  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions);
  redirect('/');
}

export async function signOut(): Promise<void> {
  try {
    await apiRequest('/auth/sign-out', { method: 'POST' });
  } catch {
    // The user leaves either way; the API session still expires on its own.
  }
  // Same attributes with maxAge 0: a __Host- cookie can only be replaced with Secure.
  (await cookies()).set(SESSION_COOKIE, '', {
    ...sessionCookieOptions,
    maxAge: 0,
  });
  redirect('/login');
}
