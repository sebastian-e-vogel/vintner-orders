import 'server-only';

import { unstable_rethrow } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { ApiError, inRouteHandler } from './api';

// Route handlers answer an ended session with 401 JSON (ADR 0006); Next's own
// control-flow errors (notFound, redirect) pass through.
export function withSession<C = unknown>(
  handler: (request: NextRequest, context: C) => Promise<Response> | Response,
) {
  return async (request: NextRequest, context: C) => {
    try {
      return await inRouteHandler(() => handler(request, context));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return Response.json({ error: 'Not signed in.' }, { status: 401 });
      }
      unstable_rethrow(error);
      return Response.json({ error: 'Request failed.' }, { status: 502 });
    }
  };
}
