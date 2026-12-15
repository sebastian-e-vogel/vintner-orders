import 'server-only';

import { cookies } from 'next/headers';
import { cache } from 'react';
import { currentUserSchema } from '@vintner/contracts';
import { apiFetch } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/session';

// Cached per request, so a page and the header share one /auth/me call. A 401
// sends the user to /login. Each page calls this itself: layouts do not re-run
// on navigation, so they cannot be the only gate.
export const getCurrentUser = cache(() =>
  apiFetch('/auth/me', currentUserSchema),
);

// For /login: a 401 or any failure means "show the form", so it never redirects and cannot loop.
export async function hasValidSession(): Promise<boolean> {
  if (!(await cookies()).has(SESSION_COOKIE)) return false;
  try {
    await apiFetch('/auth/me', currentUserSchema, undefined, {
      onUnauthorized: 'throw',
    });
    return true;
  } catch {
    return false;
  }
}
