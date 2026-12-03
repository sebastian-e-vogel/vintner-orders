import { useEffect, useState } from 'react';
import type { Customer } from '@vintner/contracts';

export const minQueryLength = 3;
const debounceMs = 250;

// `customers` is null when the search failed.
type Settled = { query: string; customers: Customer[] | null };

export type CustomerSearch = {
  status: 'idle' | 'loading' | 'error' | 'done';
  customers: Customer[];
};

// Searches through the same-origin route handler (ADR 0006) once `query` has
// 3+ characters and has stopped changing. Loading is derived: it is the time
// until the answer for the current query arrives.
export function useCustomerSearch(query: string): CustomerSearch {
  const [settled, setSettled] = useState<Settled>();

  // The timer and the request live outside React, so an effect syncs with them.
  useEffect(() => {
    if (query.length < minQueryLength) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/customers?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error(String(response.status));
        // Our own route handler already parsed this with the contract.
        const customers = (await response.json()) as Customer[];
        setSettled({ query, customers });
      } catch {
        if (!controller.signal.aborted) setSettled({ query, customers: null });
      }
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  if (query.length < minQueryLength) return { status: 'idle', customers: [] };
  if (settled?.query !== query) return { status: 'loading', customers: [] };
  if (settled.customers === null) return { status: 'error', customers: [] };
  return { status: 'done', customers: settled.customers };
}
