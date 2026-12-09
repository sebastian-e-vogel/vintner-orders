'use server';

import { type SignInState, validateSignIn } from './signInState';

// A Server Action is a public POST endpoint, so the input is validated here too.
export async function signIn(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const invalid = validateSignIn(formData);
  if (invalid) return invalid;
  return {
    status: 'error',
    email: String(formData.get('email')),
    reason: 'not_connected',
  };
}
