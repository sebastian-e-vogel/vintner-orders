import Link from 'next/link';
import { WinesBackToFirst } from './WinesBackToFirst';

type WinesPagerProps = {
  nextCursor: string | null;
  hasCursor: boolean;
  pageHref: (cursor: string | null) => string;
  // Called with the cursor of the page being opened, '' for the first.
  onNavigate: (cursor: string) => void;
};

export function WinesPager({
  nextCursor,
  hasCursor,
  pageHref,
  onNavigate,
}: WinesPagerProps) {
  if (nextCursor === null && !hasCursor) return null;
  return (
    <nav aria-label="Wine pages" className="flex items-center gap-3">
      {nextCursor !== null && (
        <Link
          href={pageHref(nextCursor)}
          scroll={false}
          onClick={() => onNavigate(nextCursor)}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Next 50
        </Link>
      )}
      {hasCursor && (
        <WinesBackToFirst
          href={pageHref(null)}
          onClick={() => onNavigate('')}
        />
      )}
    </nav>
  );
}
