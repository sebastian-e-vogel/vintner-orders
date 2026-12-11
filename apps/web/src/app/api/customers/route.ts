import type { NextRequest } from 'next/server';
import { customersQuerySchema } from '@vintner/contracts';
import { ApiError } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/session';
import { searchCustomers } from '@/features/order/api';

// Read-only typeahead endpoint for the caller combobox (ADR 0006). It validates `q`
// with the contract and delegates to the server-only API code; the browser never calls the API.
export async function GET(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) return signedOut();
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
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return signedOut();
    return Response.json({ error: 'Customer search failed.' }, { status: 502 });
  }
}

// JSON, not a redirect: the combobox calls this with fetch and sends the user to /login.
function signedOut() {
  return Response.json({ error: 'Not signed in.' }, { status: 401 });
}
