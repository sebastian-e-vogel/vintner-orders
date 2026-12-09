import { describe, expect, it } from 'vitest';
import { tokenFromSetCookie } from './session';

const headers = (...cookies: string[]) => {
  const result = new Headers();
  for (const cookie of cookies) result.append('Set-Cookie', cookie);
  return result;
};

describe('tokenFromSetCookie', () => {
  it('reads the token, ignoring the attributes', () => {
    expect(
      tokenFromSetCookie(
        headers(
          '__Host-sid=abc.def_1-2%3D; Path=/; HttpOnly; Secure; SameSite=Lax',
        ),
      ),
    ).toBe('abc.def_1-2%3D');
  });

  it('finds the session among other cookies', () => {
    expect(
      tokenFromSetCookie(headers('other=1; Path=/', '__Host-sid=tok; Path=/')),
    ).toBe('tok');
  });

  it('keeps an = inside the value', () => {
    expect(tokenFromSetCookie(headers('__Host-sid=a=b; Path=/'))).toBe('a=b');
  });

  it.each([[[]], [['other=1']], [['__Host-sid=; Path=/']]])(
    'is null when there is no token (%j)',
    (cookies) => {
      expect(tokenFromSetCookie(headers(...cookies))).toBeNull();
    },
  );
});
