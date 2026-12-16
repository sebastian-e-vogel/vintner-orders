import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { APIRequestContext } from '@playwright/test';
import { API_URL } from './ports';
import { authFile, type Role } from './users';

export { API_URL };

// Fixed ids from the deterministic seed.
export const customerId = 'c1000000-0000-4000-8000-000000000001';
export const wineIds = {
  inStock: 'b1000000-0000-4000-8000-000000000001',
  outOfStock: 'b1000000-0000-4000-8000-000000000006',
};

// The Cookie header of the session that the setup project saved for a role. Signing in to
// the API from this request context would send that cookie and replace the session the specs share.
export function sessionHeaders(role: Role = 'rep') {
  const { cookies } = JSON.parse(readFileSync(authFile(role), 'utf8')) as {
    cookies: { name: string; value: string }[];
  };
  const session = cookies.find((cookie) => cookie.name === '__Host-sid');
  if (!session) throw new Error(`No session in the saved ${role} state`);
  return { Cookie: `__Host-sid=${session.value}` };
}

export async function setPolicy(
  request: APIRequestContext,
  policy: 'strict' | 'flexible',
) {
  const response = await request.put(`${API_URL}/settings/inventory-policy`, {
    headers: sessionHeaders('admin'),
    data: { policy },
  });
  if (!response.ok()) throw new Error(`Could not set policy ${policy}`);
}

export async function saveRequest(
  request: APIRequestContext,
  wineId: string,
  quantity: number,
) {
  const response = await request.post(`${API_URL}/order-requests`, {
    headers: {
      ...sessionHeaders(),
      'Idempotency-Key': randomUUID(),
    },
    data: {
      customerId,
      contactName: 'Giulia Ferrante',
      phone: '+39 055 555 0101',
      lines: [{ wineId, quantity }],
    },
  });
  if (!response.ok()) throw new Error('Could not save the request');
}

// Tops the saved requests up so a second page exists; creates only what is missing.
export async function ensureSavedRequests(
  request: APIRequestContext,
  atLeast: number,
) {
  const response = await request.get(`${API_URL}/order-requests/count`, {
    headers: sessionHeaders(),
  });
  const { count } = (await response.json()) as { count: number };
  for (let i = count; i < atLeast; i++) {
    // A different quantity each time, so the cards can be told apart.
    await saveRequest(request, wineIds.inStock, i + 1);
  }
}
