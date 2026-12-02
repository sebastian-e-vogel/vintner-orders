import { EmptyRequests } from './EmptyRequests';
import { pluralize, type SavedRequest } from './savedRequest';
import { RequestsPager } from './RequestsPager';
import { SavedRequestCard } from './SavedRequestCard';

type SavedRequestListProps = {
  requests: SavedRequest[];
  total: number;
  nextCursor: string | null;
  hasCursor: boolean;
};

export function SavedRequestList({
  requests,
  total,
  nextCursor,
  hasCursor,
}: SavedRequestListProps) {
  return (
    <>
      <p className="mt-2 text-muted">
        Newest first. A saved request is waiting for review, so no stock is
        reserved and nothing is confirmed.
      </p>
      <p role="status" className="mt-4 text-sm font-medium">
        {pluralize(total, 'request', 'requests')}
      </p>
      <div className="mt-4 flex flex-col gap-6">
        {requests.length === 0 ? (
          <EmptyRequests />
        ) : (
          requests.map((request) => (
            <SavedRequestCard key={request.id} request={request} />
          ))
        )}
      </div>
      <RequestsPager nextCursor={nextCursor} hasCursor={hasCursor} />
    </>
  );
}
