import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveInventoryPolicy } from './actions';

const fetchMock = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}));

beforeEach(() => {
  vi.stubEnv('API_URL', 'http://api.test');
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('saveInventoryPolicy', () => {
  it('returns the saved policy and its change time', async () => {
    const updatedAt = '2026-11-04T09:00:00.000Z';
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ policy: 'strict', updatedAt })),
    );

    await expect(saveInventoryPolicy('strict')).resolves.toEqual({
      policy: 'strict',
      changedAt: updatedAt,
    });
  });

  it('returns forbidden on a 403 so the form can explain it', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 }),
    );
    await expect(saveInventoryPolicy('strict')).resolves.toBe('forbidden');
  });

  it('lets the redirect to /login through on a 401', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));
    await expect(saveInventoryPolicy('strict')).rejects.toThrow(
      'NEXT_REDIRECT',
    );
  });

  it('throws when the API fails so the form shows its error', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
    await expect(saveInventoryPolicy('strict')).rejects.toThrow();
  });

  it('rejects an invalid policy without calling the API', async () => {
    await expect(saveInventoryPolicy('loose')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
