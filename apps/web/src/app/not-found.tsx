import Link from 'next/link';
import { PageHeading } from '@/components/PageHeading';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-content space-y-4 px-8 py-8">
      <PageHeading>Page not found</PageHeading>
      <p className="text-muted">This page does not exist.</p>
      <Link href="/" className="text-primary underline">
        Back to new order
      </Link>
    </main>
  );
}
