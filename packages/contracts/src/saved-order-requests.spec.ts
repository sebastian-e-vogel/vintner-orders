import { describe, expect, it } from 'vitest';
import { savedRequestsQuerySchema } from './saved-order-requests.js';

const id = '11111111-1111-4111-8111-111111111111';

describe('savedRequestsQuerySchema', () => {
  it('defaults the limit to 50 and the cursor to none', () => {
    expect(savedRequestsQuerySchema.parse({})).toEqual({ limit: 50 });
  });

  it('coerces limit from the query string and accepts a uuid cursor', () => {
    expect(
      savedRequestsQuerySchema.parse({ limit: '100', cursor: id }),
    ).toEqual({ limit: 100, cursor: id });
  });

  it.each([
    { limit: '0' },
    { limit: '101' },
    { limit: 'abc' },
    { limit: '1.5' },
    { cursor: 'x' },
  ])('rejects %o', (query) => {
    expect(savedRequestsQuerySchema.safeParse(query).success).toBe(false);
  });
});
