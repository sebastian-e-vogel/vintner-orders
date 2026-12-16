import { describe, expect, it } from 'vitest';
import { recentWinesQuerySchema, winesQuerySchema } from './wine.js';

const id = '11111111-1111-4111-8111-111111111111';

describe('winesQuerySchema', () => {
  it('defaults the limit to 50 and every filter to none', () => {
    expect(winesQuerySchema.parse({})).toEqual({ limit: 50 });
  });

  it('trims q and coerces limit', () => {
    expect(
      winesQuerySchema.parse({
        q: '  rosé ',
        producer: 'Aubert',
        sku: 'A-1',
        cursor: id,
        limit: '100',
      }),
    ).toEqual({
      q: 'rosé',
      producer: 'Aubert',
      sku: 'A-1',
      cursor: id,
      limit: 100,
    });
  });

  it.each([
    { q: 'ro' },
    { q: '  ro  ' },
    { q: '' },
    { q: ['abc', 'def'] },
    { producer: '' },
    { sku: '' },
    { limit: '0' },
    { limit: '101' },
    { limit: 'abc' },
    { limit: '1.5' },
    { cursor: 'x' },
  ])('rejects %o', (query) => {
    expect(winesQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('recentWinesQuerySchema', () => {
  it('accepts no salesRepId', () => {
    expect(recentWinesQuerySchema.safeParse({}).success).toBe(true);
  });

  it('accepts a UUID', () => {
    expect(
      recentWinesQuerySchema.safeParse({
        salesRepId: '11111111-1111-4111-8111-111111111111',
      }).success,
    ).toBe(true);
  });

  it('rejects a value that is not a UUID', () => {
    expect(recentWinesQuerySchema.safeParse({ salesRepId: 'x' }).success).toBe(
      false,
    );
  });
});
