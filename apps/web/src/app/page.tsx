import { connection } from 'next/server';
import { PageHeading } from '@/components/PageHeading';
import { saveOrderRequest } from '@/features/order/actions';
import { NewOrderDraft } from '@/features/order/NewOrderDraft';
import {
  getCustomer,
  getLastTime,
  getProducers,
  getRecentWines,
  getWines,
} from '@/features/order/api';
import { validQuery } from '@/features/order/searchQuery';
import { getInventoryPolicy } from '@/features/settings/api';

type HomeProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function Home({ searchParams }: HomeProps) {
  await connection();
  const {
    customer: customerParam,
    q: qParam,
    producer: producerParam,
    sku: skuParam,
    cursor: cursorParam,
  } = await searchParams;
  // A repeated ?q= is treated as no search. One shorter than 3 characters is
  // kept for the input but not sent, since the API would answer 400.
  const query = typeof qParam === 'string' ? qParam.trim() : '';
  // A repeated or empty ?producer= is treated as no producer. It is not trimmed:
  // the API matches the name exactly, and an unknown one just finds no wines.
  const producer =
    typeof producerParam === 'string' && producerParam !== ''
      ? producerParam
      : undefined;
  // A repeated or empty ?sku= is treated as none.
  const sku =
    typeof skuParam === 'string' && skuParam !== '' ? skuParam : undefined;
  const cursor = Array.isArray(cursorParam) ? cursorParam[0] : cursorParam;
  const [{ policy }, result, producers, recentWines] = await Promise.all([
    getInventoryPolicy(),
    // null when the wines fail, so the draft and the search input stay on screen.
    getWines({ q: validQuery(query), producer, sku, cursor }).catch(() => null),
    // null when the list fails: the select then shows only what the URL holds.
    getProducers().catch(() => null),
    getRecentWines(),
  ]);
  // A repeated ?customer= is treated as no customer.
  const customer =
    typeof customerParam === 'string' ? await getCustomer(customerParam) : null;
  const lastTime = customer ? await getLastTime(customer.id) : null;

  return (
    <div data-wide>
      <PageHeading>New order request</PageHeading>
      <p className="mt-2 text-muted">
        Take a phone order for an existing customer. It is saved for review, and
        nothing is reserved or confirmed yet.
      </p>
      <NewOrderDraft
        customer={customer}
        wines={result?.status === 'ok' ? result.wines : []}
        nextCursor={result?.status === 'ok' ? result.nextCursor : null}
        invalidCursor={result?.status === 'invalid-cursor'}
        producers={producers}
        producer={producer ?? ''}
        query={query}
        sku={sku ?? ''}
        winesFailed={result === null}
        recentWines={recentWines}
        policy={policy}
        lastTime={lastTime}
        onSave={saveOrderRequest}
      />
    </div>
  );
}
