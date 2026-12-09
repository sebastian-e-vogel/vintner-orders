import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { searchCustomers } from '@/features/order/api';
import { customersFixture } from '@/features/order/testData';
import { ApiError } from '@/lib/api';
import { GET } from './route';

vi.mock('@/features/order/api', () => ({ searchCustomers: vi.fn() }));

const get = (search: string, cookie: string | null = '__Host-sid=token') =>
  GET(
    new NextRequest(`http://localhost/api/customers${search}`, {
      headers: cookie ? { cookie } : {},
    }),
  );

beforeEach(() => {
  vi.mocked(searchCustomers).mockReset();
});

describe('GET /api/customers', () => {
  it('returns the matches for a trimmed q', async () => {
    vi.mocked(searchCustomers).mockResolvedValue(customersFixture);
    const response = await get('?q=%20har%20');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(customersFixture);
    expect(searchCustomers).toHaveBeenCalledWith('har');
  });

  it.each(['', '?q=', '?q=ab', '?q=%20%20a%20'])(
    'answers 400 without reading the API for %j',
    async (search) => {
      const response = await get(search);
      expect(response.status).toBe(400);
      expect(searchCustomers).not.toHaveBeenCalled();
    },
  );

  it('answers 502 when the API fails', async () => {
    vi.mocked(searchCustomers).mockImplementation(async () => {
      throw new Error('down');
    });
    expect((await get('?q=har')).status).toBe(502);
  });

  it('answers 401 JSON without reading the API when there is no session cookie', async () => {
    const response = await get('?q=har', null);
    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('json');
    expect(searchCustomers).not.toHaveBeenCalled();
  });

  it('answers 401 JSON when the API says the session ended', async () => {
    vi.mocked(searchCustomers).mockRejectedValue(
      new ApiError(401, '/customers'),
    );
    expect((await get('?q=har')).status).toBe(401);
  });
});
