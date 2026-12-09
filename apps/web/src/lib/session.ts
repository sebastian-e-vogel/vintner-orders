// Next's cookie and the API's cookie share this name (ADR 0007).
export const SESSION_COOKIE = '__Host-sid';

// Always Secure: browsers accept it on http://localhost, and a __Host- name requires it.
export const sessionCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
  // Matches the API's 7 day absolute limit; the API enforces the idle timeout.
  maxAge: 7 * 24 * 60 * 60,
} as const;

// The session token from the API's Set-Cookie header, or null when it is missing.
export function tokenFromSetCookie(headers: Headers): string | null {
  for (const cookie of headers.getSetCookie()) {
    const [pair] = cookie.split(';');
    const [name, ...value] = pair.split('=');
    if (name.trim() === SESSION_COOKIE) return value.join('=') || null;
  }
  return null;
}
