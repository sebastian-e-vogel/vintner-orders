import { signInBodySchema } from '@vintner/contracts';

export type SignInState =
  | { status: 'idle' }
  | {
      status: 'invalid';
      email: string;
      fieldErrors: { email?: string; password?: string };
    }
  | {
      status: 'error';
      email: string;
      reason: 'invalid_credentials' | 'too_many_attempts' | 'failed';
    };

export const formErrorMessages = {
  invalid_credentials: 'Email or password is incorrect.',
  too_many_attempts: 'Too many attempts. Wait a minute and try again.',
  failed: 'Sign-in failed. Try again.',
};

// Returns the invalid state, or null when the body is valid.
export function validateSignIn(formData: FormData): SignInState | null {
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  if (signInBodySchema.safeParse({ email, password }).success) return null;
  const parsedEmail = signInBodySchema.shape.email.safeParse(email);
  const parsedPassword = signInBodySchema.shape.password.safeParse(password);
  return {
    status: 'invalid',
    email,
    fieldErrors: {
      email: parsedEmail.success ? undefined : 'Enter a valid email address.',
      password: parsedPassword.success ? undefined : 'Enter your password.',
    },
  };
}
