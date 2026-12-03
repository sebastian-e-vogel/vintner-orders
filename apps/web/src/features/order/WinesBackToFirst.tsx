import Link from 'next/link';

type WinesBackToFirstProps = {
  href: string;
  onClick: () => void;
};

export function WinesBackToFirst({ href, onClick }: WinesBackToFirstProps) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={onClick}
      className="rounded-md border border-border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      Back to first
    </Link>
  );
}
