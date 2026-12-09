'use client';

import { useActionState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import {
  formErrorMessages,
  type SignInState,
  validateSignIn,
} from './signInState';

type SignInFormProps = {
  action: (previous: SignInState, formData: FormData) => Promise<SignInState>;
};

export function SignInForm({ action }: SignInFormProps) {
  const [state, formAction, isPending] = useActionState<SignInState, FormData>(
    // Early feedback: skip the action when the body is already invalid.
    async (previous, formData) =>
      validateSignIn(formData) ?? action(previous, formData),
    { status: 'idle' },
  );

  const fieldErrors = state.status === 'invalid' ? state.fieldErrors : {};
  const email = state.status === 'idle' ? '' : state.email;

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-4"
    >
      <div role="alert">
        {state.status === 'error' && (
          <Banner tone="danger">{formErrorMessages[state.reason]}</Banner>
        )}
      </div>
      <Field id="email" label="Email" error={fieldErrors.email}>
        {(control) => (
          <Input
            {...control}
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            defaultValue={email}
          />
        )}
      </Field>
      <Field id="password" label="Password" error={fieldErrors.password}>
        {(control) => (
          <Input
            {...control}
            name="password"
            type="password"
            autoComplete="current-password"
          />
        )}
      </Field>
      <Button
        type="submit"
        disabled={isPending}
        loadingLabel={isPending ? 'Signing in' : undefined}
      >
        Sign in
      </Button>
    </form>
  );
}
