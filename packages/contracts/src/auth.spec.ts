import { describe, expect, it } from 'vitest';
import { roleSchema, signInBodySchema } from './index.js';

describe('auth schemas', () => {
  it('trims and lowercases the email', () => {
    expect(
      signInBodySchema.parse({
        email: '  Marta@Vintner.Example ',
        password: 'x',
      }),
    ).toEqual({ email: 'marta@vintner.example', password: 'x' });
  });

  it.each([
    { email: 'not-an-email', password: 'x' },
    { email: 'a@b.example', password: '' },
    { email: 'a@b.example' },
    {},
  ])('rejects sign-in body %j', (body) => {
    expect(signInBodySchema.safeParse(body).success).toBe(false);
  });

  it.each(['sales_rep', 'admin'])('accepts role %s', (role) => {
    expect(roleSchema.parse(role)).toBe(role);
  });

  it.each(['reviewer', 'Rep', ''])('rejects role %j', (role) => {
    expect(roleSchema.safeParse(role).success).toBe(false);
  });
});
