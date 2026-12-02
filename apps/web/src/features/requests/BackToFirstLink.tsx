import Link from 'next/link';

export function BackToFirstLink() {
  return (
    <Link
      href="/requests"
      className="rounded-md border border-border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      Back to first
    </Link>
  );
}
