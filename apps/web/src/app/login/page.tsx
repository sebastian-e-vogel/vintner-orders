import type { Metadata } from 'next';
import { signIn } from '@/features/auth/actions';
import { SignInForm } from '@/features/auth/SignInForm';

export const metadata: Metadata = { title: 'Sign in · Vintner Orders' };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm rounded-md border border-border bg-surface p-6">
        <h1 className="mb-6 text-2xl font-semibold">Vintner Orders</h1>
        <SignInForm action={signIn} />
      </div>
    </main>
  );
}
