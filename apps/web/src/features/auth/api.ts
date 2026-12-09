import 'server-only';

import { cache } from 'react';
import { currentUserSchema } from '@vintner/contracts';
import { apiFetch } from '@/lib/api';

// Cached per request, so a page and the header share one /auth/me call. A 401
// sends the user to /login. Each page calls this itself: layouts do not re-run
// on navigation, so they cannot be the only gate.
export const getCurrentUser = cache(() =>
  apiFetch('/auth/me', currentUserSchema),
);
