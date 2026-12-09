import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

const request = (cookie?: string) =>
  new NextRequest('http://localhost/requests', {
    headers: cookie ? { cookie } : {},
  });

describe('proxy', () => {
  it('redirects to /login without a session cookie', () => {
    const response = proxy(request());
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost/login');
  });

  it('lets a request with the cookie through, without checking it', () => {
    const response = proxy(request('__Host-sid=whatever'));
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});

describe('proxy matcher', () => {
  const matcher = new RegExp(`^${config.matcher[0]}$`);

  it.each(['/', '/requests', '/settings', '/loginx', '/apiary'])(
    'covers %s',
    (path) => expect(matcher.test(path)).toBe(true),
  );

  it.each([
    '/login',
    '/login/',
    '/api/customers',
    '/_next/static/chunk.js',
    '/_next/image',
    '/favicon.ico',
  ])('skips %s', (path) => expect(matcher.test(path)).toBe(false));
});
