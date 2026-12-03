import type { NextRequest } from 'next/server';
import { customersQuerySchema } from '@vintner/contracts';
import { searchCustomers } from '@/features/order/api';

// Read-only typeahead endpoint for the caller combobox (ADR 0006). It validates `q`
// with the contract and delegates to the server-only API code; the browser never calls the API.
export async function GET(request: NextRequest) {
  const query = customersQuerySchema.safeParse({
    q: request.nextUrl.searchParams.get('q') ?? undefined,
  });
  if (!query.success || query.data.q === undefined) {
    return Response.json(
      { error: 'q needs at least 3 characters.' },
      { status: 400 },
    );
  }
  try {
    return Response.json(await searchCustomers(query.data.q));
  } catch {
    return Response.json({ error: 'Customer search failed.' }, { status: 502 });
  }
}
