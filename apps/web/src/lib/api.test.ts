import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, apiRequest, inRouteHandler } from './api';

const fetchMock = vi.fn();
const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === '__Host-sid' && jar.token ? { value: jar.token } : undefined,
  }),
}));
const schema = {
  parse(data: unknown) {
    if (typeof data !== 'object' || data === null || !('ok' in data)) {
      throw new Error('bad shape');
    }
    return data as { ok: boolean };
  },
};

function respond(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  vi.stubEnv('API_URL', 'http://api.test');
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('apiFetch', () => {
  it('calls API_URL + path without caching and returns the parsed body', async () => {
    respond({ ok: true });

    await expect(apiFetch('/thing', schema)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/thing',
      expect.objectContaining({ cache: 'no-store' }),
    );
  });

  it('passes the init through but keeps no-store', async () => {
    respond({ ok: true });

    await apiFetch('/thing', schema, { method: 'PUT', cache: 'force-cache' });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/thing',
      expect.objectContaining({ method: 'PUT', cache: 'no-store' }),
    );
  });

  it.each([404, 500])('rejects a %i response', async (status) => {
    respond({ message: 'nope' }, status);
    await expect(apiFetch('/thing', schema)).rejects.toThrow(String(status));
  });

  it('rejects a malformed response', async () => {
    respond({ nope: 1 });
    await expect(apiFetch('/thing', schema)).rejects.toThrow('bad shape');
  });

  it('rejects a body that is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }));
    await expect(apiFetch('/thing', schema)).rejects.toThrow();
  });

  it('propagates a network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(apiFetch('/thing', schema)).rejects.toThrow('fetch failed');
  });

  it.each(['', undefined])(
    'fails clearly without calling fetch when API_URL is %j',
    async (value) => {
      vi.stubEnv('API_URL', value);

      await expect(apiFetch('/thing', schema)).rejects.toThrow(
        'API_URL is not set',
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});

describe('apiRequest', () => {
  it('returns non-2xx responses to the caller', async () => {
    respond({ reason: 'x' }, 422);
    const response = await apiRequest('/thing');
    expect(response.status).toBe(422);
  });

  it('fails clearly without calling fetch when API_URL is not set', async () => {
    vi.stubEnv('API_URL', '');
    await expect(apiRequest('/thing')).rejects.toThrow('API_URL is not set');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ApiError', () => {
  it('carries the status of a failed response', async () => {
    respond({}, 400);
    await expect(apiFetch('/x', schema)).rejects.toMatchObject({
      status: 400,
      message: 'API request failed: 400 /x',
    });
    await expect(apiFetch('/x', schema)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('session cookie', () => {
  const sentCookie = () =>
    (fetchMock.mock.calls[0][1].headers as Headers).get('Cookie');

  afterEach(() => {
    jar.token = undefined;
  });

  it('forwards the session as the Cookie header, keeping the caller headers', async () => {
    jar.token = 'abc';
    respond({ ok: true });
    await apiRequest('/thing', { headers: { 'Idempotency-Key': 'k' } });
    expect(sentCookie()).toBe('__Host-sid=abc');
    expect(
      (fetchMock.mock.calls[0][1].headers as Headers).get('Idempotency-Key'),
    ).toBe('k');
  });

  it('sends no Cookie header without a session', async () => {
    respond({ ok: true });
    await apiRequest('/thing');
    expect(sentCookie()).toBeNull();
  });
});

describe('401 handling', () => {
  it('redirects to /login on a 401', async () => {
    respond({ statusCode: 401, message: 'Unauthorized' }, 401);
    await expect(apiFetch('/thing', schema)).rejects.toThrow('NEXT_REDIRECT');
  });

  it('throws ApiError instead when asked to, carrying the API message', async () => {
    respond({ statusCode: 401, message: 'Unauthorized' }, 401);
    await expect(
      apiFetch('/thing', schema, undefined, { onUnauthorized: 'throw' }),
    ).rejects.toMatchObject({ status: 401, apiMessage: 'Unauthorized' });
  });

  it('throws instead of redirecting inside a route handler', async () => {
    respond({ statusCode: 401, message: 'Unauthorized' }, 401);
    await expect(
      inRouteHandler(() => apiFetch('/thing', schema)),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('carries the API message of a 429', async () => {
    respond({ statusCode: 429, message: 'Too Many Requests' }, 429);
    await expect(apiFetch('/thing', schema)).rejects.toMatchObject({
      status: 429,
      apiMessage: 'Too Many Requests',
    });
  });
});
