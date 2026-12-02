import 'server-only';

import {
  savedRequestCountSchema,
  savedRequestPageSchema,
  type SavedRequestListItem,
} from '@vintner/contracts';
import { ApiError, apiFetch } from '@/lib/api';
import { formatBottleSize } from '@/lib/formatBottleSize';
import { PAGE_SIZE } from './pageSize';
import type { SavedRequest } from './savedRequest';

function toSavedRequest(item: SavedRequestListItem): SavedRequest {
  return {
    id: item.id,
    savedAt: item.createdAt,
    customer: item.customer.name,
    usualContact: item.customer.contactName,
    contactName: item.contactName,
    phone: item.phone,
    salesRepName: item.salesRepName,
    policy: item.policy,
    note: item.notes === '' ? undefined : item.notes,
    lines: item.lines.map((line) => ({
      id: line.wine.id,
      producer: line.wine.producer,
      wine: line.wine.name,
      region: line.wine.region,
      vintage: line.wine.vintage,
      size: formatBottleSize(line.wine.sizeMl),
      requested: line.quantity,
      availableAtSave: line.availableAtSave,
      shortBy: line.shortBy,
    })),
  };
}

export type SavedRequestsResult =
  | { status: 'ok'; requests: SavedRequest[]; nextCursor: string | null }
  | { status: 'invalid-cursor' };

export async function getSavedRequests(
  cursor?: string,
): Promise<SavedRequestsResult> {
  const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (cursor) query.set('cursor', cursor);
  try {
    const { items, nextCursor } = await apiFetch(
      `/order-requests?${query}`,
      savedRequestPageSchema,
    );
    return { status: 'ok', requests: items.map(toSavedRequest), nextCursor };
  } catch (error) {
    // The only input the page sends is the cursor, so a 400 means a bad cursor.
    if (error instanceof ApiError && error.status === 400) {
      return { status: 'invalid-cursor' };
    }
    throw error;
  }
}

export async function getSavedRequestCount(): Promise<number> {
  const { count } = await apiFetch(
    '/order-requests/count',
    savedRequestCountSchema,
  );
  return count;
}
