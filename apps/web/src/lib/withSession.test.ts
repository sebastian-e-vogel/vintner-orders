import { NextRequest } from 'next/server';
import { notFound } from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch } from './api';
import { withSession } from './withSession';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}));

const request = new NextRequest('http://localhost/api/x');
const schema = { parse: (data: unknown) => data };

beforeEach(() => {
  vi.stubEnv('API_URL', 'http://api.test');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('withSession', () => {
  it('passes the answer, the request and the context through', async () => {
    const handler = vi.fn(async () => Response.json({ q: 1 }, { status: 400 }));
    const response = await withSession(handler)(request, 'ctx');
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ q: 1 });
    expect(handler).toHaveBeenCalledWith(request, 'ctx');
  });

  it('answers 401 JSON when the handler throws an API 401', async () => {
    const response = await withSession(async () => {
      throw new ApiError(401, '/x');
    })(request, undefined);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Not signed in.' });
  });

  it('answers 401 JSON for apiFetch with onUnauthorized throw', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 401 })),
    );
    const response = await withSession(async () =>
      Response.json(
        await apiFetch('/x', schema, undefined, { onUnauthorized: 'throw' }),
      ),
    )(request, undefined);
    expect(response.status).toBe(401);
  });

  it.each([new Error('down'), new ApiError(500, '/x')])(
    'answers 502 JSON for %s',
    async (error) => {
      const response = await withSession(async () => {
        throw error;
      })(request, undefined);
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ error: 'Request failed.' });
    },
  );

  it('lets notFound() through instead of answering 502', async () => {
    await expect(
      withSession(async () => notFound())(request, undefined),
    ).rejects.toBeDefined();
  });
});
