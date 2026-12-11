import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

const request = (cookie?: string, path = '/requests') =>
  new NextRequest(`http://localhost${path}`, {
    headers: cookie ? { cookie } : {},
  });

describe('proxy', () => {
  it('redirects to /login without a session cookie', () => {
    const response = proxy(request());
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost/login');
  });

  it.each(['/api/customers?q=har', '/api/anything-else'])(
    'answers 401 JSON for %s without a session cookie',
    async (path) => {
      const response = proxy(request(undefined, path));
      expect(response.status).toBe(401);
      expect(response.headers.get('content-type')).toContain('json');
      expect(response.headers.get('location')).toBeNull();
      expect(await response.json()).toEqual({ error: 'Not signed in.' });
    },
  );

  it('lets an /api request with the cookie through', () => {
    const response = proxy(request('__Host-sid=whatever', '/api/customers'));
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('lets a request with the cookie through, without checking it', () => {
    const response = proxy(request('__Host-sid=whatever'));
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});

describe('proxy matcher', () => {
  const matcher = new RegExp(`^${config.matcher[0]}$`);

  it.each([
    '/',
    '/requests',
    '/settings',
    '/loginx',
    '/apiary',
    '/api/customers',
  ])('covers %s', (path) => expect(matcher.test(path)).toBe(true));

  it.each([
    '/login',
    '/login/',
    '/_next/static/chunk.js',
    '/_next/image',
    '/favicon.ico',
  ])('skips %s', (path) => expect(matcher.test(path)).toBe(false));
});
