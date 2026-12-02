import { describe, expect, it } from 'vitest';
import { customersQuerySchema, pingSchema } from './index.js';

describe('pingSchema', () => {
  it('accepts a message', () => {
    expect(pingSchema.parse({ message: 'hi' })).toEqual({ message: 'hi' });
  });

  it('rejects an empty message', () => {
    expect(pingSchema.safeParse({ message: '' }).success).toBe(false);
  });
});

describe('customersQuerySchema', () => {
  it('defaults the limit to 20 and leaves q out', () => {
    expect(customersQuerySchema.parse({})).toEqual({ limit: 20 });
  });

  it('trims q and coerces the limit', () => {
    expect(customersQuerySchema.parse({ q: ' ana ', limit: '50' })).toEqual({
      q: 'ana',
      limit: 50,
    });
  });

  it.each([{ q: 'ab' }, { q: '  a  ' }, { q: '   ' }])(
    'rejects a short q %j',
    (query) => {
      expect(customersQuerySchema.safeParse(query).success).toBe(false);
    },
  );

  it.each(['0', '51', '1.5', 'abc'])('rejects limit %s', (limit) => {
    expect(customersQuerySchema.safeParse({ limit }).success).toBe(false);
  });
});
