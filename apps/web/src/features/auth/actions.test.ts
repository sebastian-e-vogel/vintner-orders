import { describe, expect, it } from 'vitest';
import { signIn } from './actions';

function form(email: string, password: string) {
  const data = new FormData();
  data.set('email', email);
  data.set('password', password);
  return data;
}

describe('signIn', () => {
  const idle = { status: 'idle' } as const;

  it('returns field errors for an invalid email and an empty password', async () => {
    expect(await signIn(idle, form('nope', ''))).toEqual({
      status: 'invalid',
      email: 'nope',
      fieldErrors: {
        email: 'Enter a valid email address.',
        password: 'Enter your password.',
      },
    });
  });

  it('flags only the empty password', async () => {
    const result = await signIn(idle, form('ana@example.com', ''));
    expect(result).toMatchObject({
      status: 'invalid',
      fieldErrors: { email: undefined, password: 'Enter your password.' },
    });
  });

  it('returns the not-connected error for a valid body, keeping the email as typed', async () => {
    expect(await signIn(idle, form(' Ana@Example.com ', 'secret'))).toEqual({
      status: 'error',
      email: ' Ana@Example.com ',
      reason: 'not_connected',
    });
  });
});
