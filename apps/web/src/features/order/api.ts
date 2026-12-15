import 'server-only';

import {
  customerListSchema,
  customerSchema,
  lastTimeResponseSchema,
  saveOrderRequestInvalidSchema,
  saveOrderRequestRejectedSchema,
  saveOrderRequestResponseSchema,
  producerListSchema,
  winePageSchema,
  wineListSchema,
  type OrderRequestInput,
  type Wine,
} from '@vintner/contracts';
import { redirect, unstable_rethrow } from 'next/navigation';
import { ApiError, apiFetch, apiRequest } from '@/lib/api';
import type { SaveResult } from './saveResult';

// The combobox shows up to 10 options. `q` needs 3+ characters (the API answers 400).
export function searchCustomers(q: string) {
  return apiFetch(
    `/customers?q=${encodeURIComponent(q)}&limit=10`,
    customerListSchema,
    undefined,
    // The route handler's withSession answers the 401 as JSON; a redirect would not.
    { onUnauthorized: 'throw' },
  );
}

// null when the id is unknown (404) or malformed (400); other failures throw.
export async function getCustomer(id: string) {
  try {
    return await apiFetch(
      `/customers/${encodeURIComponent(id)}`,
      customerSchema,
    );
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && [400, 404].includes(error.status)) {
      return null;
    }
    throw error;
  }
}

export type WinesResult =
  | { status: 'ok'; wines: Wine[]; nextCursor: string | null }
  | { status: 'invalid-cursor' };

// One page of 50. `q` (3+ characters) matches name and SKU; `producer` is exact.
export async function getWines({
  q,
  producer,
  cursor,
}: {
  q?: string;
  producer?: string;
  cursor?: string;
} = {}): Promise<WinesResult> {
  const params = new URLSearchParams({ limit: '50' });
  if (q) params.set('q', q);
  if (producer) params.set('producer', producer);
  if (cursor) params.set('cursor', cursor);
  try {
    const { items, nextCursor } = await apiFetch(
      `/wines?${params}`,
      winePageSchema,
    );
    return { status: 'ok', wines: items, nextCursor };
  } catch (error) {
    unstable_rethrow(error);
    // q is checked before sending, so with a cursor a 400 means a bad or unknown cursor.
    if (cursor && error instanceof ApiError && error.status === 400) {
      return { status: 'invalid-cursor' };
    }
    throw error;
  }
}

// Every producer name, for the "Show" select.
export function getProducers() {
  return apiFetch('/wines/producers', producerListSchema);
}

// Most recent first.
export function getRecentWines() {
  return apiFetch('/recent-wines', wineListSchema);
}

export function getLastTime(customerId: string) {
  return apiFetch(`/customers/${customerId}/last-time`, lastTimeResponseSchema);
}

// Every outcome becomes a SaveResult: anything unexpected is `error`, so the
// caller keeps the idempotency key and can retry safely.
export async function postOrderRequest(
  input: OrderRequestInput,
  idempotencyKey: string,
): Promise<SaveResult> {
  try {
    const response = await apiRequest('/order-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(input),
    });
    const body: unknown = await response.json();
    if (response.status === 200 || response.status === 201) {
      return {
        status: 'saved',
        request: saveOrderRequestResponseSchema.parse(body),
      };
    }
    // A session that ended while the form was open: back to the login page.
    if (response.status === 401) redirect('/login');
    if (response.status === 400) {
      const { fieldErrors } = saveOrderRequestInvalidSchema.parse(body);
      return { status: 'invalid', fieldErrors };
    }
    if (response.status === 422) {
      return {
        status: 'rejected',
        rejection: saveOrderRequestRejectedSchema.parse(body),
      };
    }
    return { status: 'error' };
  } catch (error) {
    unstable_rethrow(error);
    return { status: 'error' };
  }
}
