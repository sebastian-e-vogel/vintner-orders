import { connection } from 'next/server';
import { PageHeading } from '@/components/PageHeading';
import {
  getSavedRequestCount,
  getSavedRequests,
} from '@/features/requests/api';
import { InvalidCursor } from '@/features/requests/InvalidCursor';
import { SavedRequestList } from '@/features/requests/SavedRequestList';

type RequestsPageProps = {
  searchParams: Promise<{ cursor?: string | string[] }>;
};

export default async function RequestsPage({
  searchParams,
}: RequestsPageProps) {
  await connection();
  const { cursor: rawCursor } = await searchParams;
  const cursor = Array.isArray(rawCursor) ? rawCursor[0] : rawCursor;
  const [result, total] = await Promise.all([
    getSavedRequests(cursor),
    getSavedRequestCount(),
  ]);

  return (
    <>
      <PageHeading>Saved requests</PageHeading>
      {result.status === 'invalid-cursor' ? (
        <InvalidCursor />
      ) : (
        <SavedRequestList
          requests={result.requests}
          total={total}
          nextCursor={result.nextCursor}
          hasCursor={Boolean(cursor)}
        />
      )}
    </>
  );
}
