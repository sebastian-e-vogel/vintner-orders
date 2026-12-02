import Link from 'next/link';
import { PAGE_SIZE } from './pageSize';
import { BackToFirstLink } from './BackToFirstLink';

type RequestsPagerProps = {
  nextCursor: string | null;
  hasCursor: boolean;
};

export function RequestsPager({ nextCursor, hasCursor }: RequestsPagerProps) {
  if (nextCursor === null && !hasCursor) return null;
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center gap-3">
      {nextCursor !== null && (
        <Link
          href={`/requests?cursor=${nextCursor}`}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Next {PAGE_SIZE}
        </Link>
      )}
      {hasCursor && <BackToFirstLink />}
    </nav>
  );
}
