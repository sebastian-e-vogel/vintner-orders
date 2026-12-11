import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SignInForm } from './SignInForm';
import type { SignInState } from './signInState';

const fillIn = async (
  user: ReturnType<typeof userEvent.setup>,
  email: string,
  password: string,
) => {
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
};

describe('SignInForm', () => {
  it('has labelled fields, autofocus on email and autocomplete hints', () => {
    render(<SignInForm action={vi.fn()} />);
    const email = screen.getByLabelText('Email');
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
  });

  it('shows field errors and does not call the action for an empty form', async () => {
    const action = vi.fn();
    const user = userEvent.setup();
    render(<SignInForm action={action} />);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(action).not.toHaveBeenCalled();
  });

  it('rejects an invalid email', async () => {
    const action = vi.fn();
    const user = userEvent.setup();
    render(<SignInForm action={action} />);
    await fillIn(user, 'not-an-email', 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Enter your password.')).not.toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid_credentials', 'Email or password is incorrect.'],
    ['too_many_attempts', 'Too many attempts. Wait a minute and try again.'],
    ['failed', 'Sign-in failed. Try again.'],
  ] as const)('shows the %s message', async (reason, message) => {
    const action = vi.fn(async (): Promise<SignInState> => ({
      status: 'error',
      email: 'ana@example.com',
      reason,
    }));
    const user = userEvent.setup();
    render(<SignInForm action={action} />);
    await fillIn(user, 'ana@example.com', 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('keeps the email and clears the password after an error', async () => {
    const action = vi.fn(async (): Promise<SignInState> => ({
      status: 'error',
      email: 'ana@example.com',
      reason: 'invalid_credentials',
    }));
    const user = userEvent.setup();
    render(<SignInForm action={action} />);
    await fillIn(user, 'ana@example.com', 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByText('Email or password is incorrect.');
    await waitFor(() =>
      expect(screen.getByLabelText('Password')).toHaveValue(''),
    );
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com');
  });

  it('blocks a repeated submit while pending', async () => {
    let finish: (state: SignInState) => void = () => {};
    const action = vi.fn(
      () => new Promise<SignInState>((resolve) => (finish = resolve)),
    );
    const user = userEvent.setup();
    render(<SignInForm action={action} />);
    await fillIn(user, 'ana@example.com', 'secret');
    await user.keyboard('{Enter}');
    const button = await screen.findByRole('button', { name: /Sign/ });
    await waitFor(() => expect(button).toBeDisabled());
    expect(screen.getByText('Signing in')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    await user.click(button);
    expect(action).toHaveBeenCalledTimes(1);
    finish({ status: 'error', email: 'ana@example.com', reason: 'failed' });
    // The alert region is always rendered (empty), so wait for the message itself.
    expect(
      await screen.findByText('Sign-in failed. Try again.'),
    ).toBeInTheDocument();
  });
});
