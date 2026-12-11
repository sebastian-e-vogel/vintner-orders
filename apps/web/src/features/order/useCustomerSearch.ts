import { useEffect, useState } from 'react';
import type { Customer } from '@vintner/contracts';
import { useDebouncedCallback } from './useDebouncedCallback';

export const minQueryLength = 3;
const debounceMs = 250;

// `customers` is null when the search failed.
type Settled = { query: string; customers: Customer[] | null };

export type CustomerSearch = {
  status: 'idle' | 'loading' | 'error' | 'done';
  customers: Customer[];
};

// Searches through the same-origin route handler (ADR 0006) once `query` has
// 3+ characters and has stopped changing (debounced). Loading is derived: it is the time
// until the answer for the current query arrives.
export function useCustomerSearch(query: string): CustomerSearch {
  const [settled, setSettled] = useState<Settled>();
  const search = useDebouncedCallback(
    async (query: string, signal: AbortSignal) => {
      try {
        const response = await fetch(
          `/api/customers?q=${encodeURIComponent(query)}`,
          { signal },
        );
        if (response.status === 401) {
          // The session ended: a fetch cannot follow a redirect to a page, so navigate.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- hard navigation drops the stale client state
          window.location.href = '/login';
          return;
        }
        if (!response.ok) throw new Error(String(response.status));
        // Our own route handler already parsed this with the contract.
        const customers = (await response.json()) as Customer[];
        setSettled({ query, customers });
      } catch {
        if (!signal.aborted) setSettled({ query, customers: null });
      }
    },
    debounceMs,
  );

  // The request lives outside React, so an effect syncs with it.
  useEffect(() => {
    if (query.length < minQueryLength) return;
    const controller = new AbortController();
    search.run(query, controller.signal);
    return () => {
      search.cancel();
      controller.abort();
    };
  }, [query, search]);

  if (query.length < minQueryLength) return { status: 'idle', customers: [] };
  if (settled?.query !== query) return { status: 'loading', customers: [] };
  if (settled.customers === null) return { status: 'error', customers: [] };
  return { status: 'done', customers: settled.customers };
}
