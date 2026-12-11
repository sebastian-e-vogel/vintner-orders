import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn, signOut } from './actions';

const fetchMock = vi.fn();
const cookieSet = vi.hoisted(() => vi.fn());
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'old' }), set: cookieSet }),
}));

const user = {
  id: 'c1000000-0000-4000-8000-000000000001',
  email: 'ana@example.com',
  name: 'Ana',
  role: 'sales_rep',
  salesRepId: 'd1000000-0000-4000-8000-000000000001',
};

function form(email: string, password: string) {
  const data = new FormData();
  data.set('email', email);
  data.set('password', password);
  return data;
}

function signedIn(token = 'tok-123') {
  const headers = new Headers();
  headers.append('Set-Cookie', `__Host-sid=${token}; Path=/; HttpOnly; Secure`);
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(user), { status: 200, headers }),
  );
}

beforeEach(() => {
  vi.stubEnv('API_URL', 'http://api.test');
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  cookieSet.mockReset();
});

describe('signIn', () => {
  const idle = { status: 'idle' } as const;

  it('returns field errors for an invalid email and an empty password, without calling the API', async () => {
    expect(await signIn(idle, form('nope', ''))).toEqual({
      status: 'invalid',
      email: 'nope',
      fieldErrors: {
        email: 'Enter a valid email address.',
        password: 'Enter your password.',
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('flags only the empty password', async () => {
    const result = await signIn(idle, form('ana@example.com', ''));
    expect(result).toMatchObject({
      status: 'invalid',
      fieldErrors: { email: undefined, password: 'Enter your password.' },
    });
  });

  it('posts the normalized body, sets the cookie from the API token and redirects to /', async () => {
    signedIn();
    await expect(
      signIn(idle, form(' Ana@Example.com ', 'secret')),
    ).rejects.toThrow('NEXT_REDIRECT');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/auth/sign-in');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      email: 'ana@example.com',
      password: 'secret',
    });
    expect(cookieSet).toHaveBeenCalledWith('__Host-sid', 'tok-123', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 604800,
    });
  });

  it.each([
    [401, 'invalid_credentials'],
    [429, 'too_many_attempts'],
    [400, 'failed'],
    [403, 'failed'],
    [500, 'failed'],
  ])(
    'maps a %i to %s, keeping the email as typed, and sets no cookie',
    async (status, reason) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ message: 'x' }), { status }),
      );
      expect(await signIn(idle, form(' Ana@Example.com ', 'secret'))).toEqual({
        status: 'error',
        email: ' Ana@Example.com ',
        reason,
      });
      expect(cookieSet).not.toHaveBeenCalled();
    },
  );

  it('fails when the API is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    expect(await signIn(idle, form('ana@example.com', 'secret'))).toMatchObject(
      { status: 'error', reason: 'failed' },
    );
  });

  it('fails when a 200 carries no session cookie', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(user), { status: 200 }),
    );
    expect(await signIn(idle, form('ana@example.com', 'secret'))).toMatchObject(
      { status: 'error', reason: 'failed' },
    );
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it('never returns the token or the user', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));
    const result = JSON.stringify(
      await signIn(idle, form('ana@example.com', 'secret')),
    );
    expect(result).not.toContain('secret');
    expect(result).not.toContain('tok-');
  });
});

describe('signOut', () => {
  it('calls the API with the session, clears the cookie and goes to /login', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(signOut()).rejects.toThrow('NEXT_REDIRECT');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/auth/sign-out');
    expect(init.method).toBe('POST');
    expect(init.headers.get('Cookie')).toBe('__Host-sid=old');
    expect(cookieSet).toHaveBeenCalledWith(
      '__Host-sid',
      '',
      expect.objectContaining({ maxAge: 0, secure: true, path: '/' }),
    );
  });

  it('still clears the cookie and leaves when the API call fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(signOut()).rejects.toThrow('NEXT_REDIRECT');
    expect(cookieSet).toHaveBeenCalledTimes(1);
  });
});
