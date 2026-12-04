'use client';

import { useState } from 'react';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import type { InventoryPolicy } from '@/lib/inventoryPolicy';
import { groupByProducer } from './groupByProducer';
import type { GoTo } from './goTo';
import { focusAtStart } from './focusHelpers';
import { InvalidWineCursor } from './InvalidWineCursor';
import { NoWinesMatch } from './NoWinesMatch';
import { ProducerGroupCard } from './ProducerGroupCard';
import { SkuNote } from './SkuNote';
import { validQuery } from './searchQuery';
import { useWineSearch } from './useWineSearch';
import { WineSearch } from './WineSearch';
import { WinesPager } from './WinesPager';
import type { Wine } from '@vintner/contracts';

export const allProducers = '';

type WineSectionProps = {
  wines: Wine[];
  // The ?cursor= of this page, '' for the first.
  cursor: string;
  nextCursor: string | null;
  invalidCursor: boolean;
  // The URL of another page: a cursor, or null for the first.
  pageHref: (cursor: string | null) => string;
  lines: Record<string, string>;
  policy: InventoryPolicy;
  lastTimeQuantities: Record<string, number>;
  // Latest add message, announced to screen readers.
  statusMessage: string;
  // The ?q= from the URL as typed, and whether a new search is loading.
  query: string;
  // The ?sku= from the URL, or '' when the page is not narrowed to one wine.
  sku?: string;
  isSearching: boolean;
  // True when the wines could not be loaded.
  hasError: boolean;
  // The producer names from the API, or null when that list could not be loaded.
  producers: string[] | null;
  // The ?producer= from the URL, or allProducers.
  producer: string;
  producerRef?: React.Ref<HTMLSelectElement>;
  goTo?: GoTo;
  // Called with the trimmed text once typing stops; '' clears the search.
  onSearchChange: (query: string) => void;
  onProducerChange: (producer: string) => void;
  onShowAllWines: () => void;
  onQuantityChange: (wineId: string, quantityText: string) => void;
};

export function WineSection({
  wines,
  cursor,
  nextCursor,
  invalidCursor,
  pageHref,
  lines,
  policy,
  lastTimeQuantities,
  statusMessage,
  query,
  sku = '',
  isSearching,
  hasError,
  producers,
  producer,
  producerRef,
  goTo,
  onSearchChange,
  onProducerChange,
  onShowAllWines,
  onQuantityChange,
}: WineSectionProps) {
  // The page a pager link opened: the list takes focus once that page shows.
  const [focusCursor, setFocusCursor] = useState<string>();
  const groups = groupByProducer(wines);
  const search = useWineSearch(query, onSearchChange);
  const shownCount = groups.reduce(
    (total, group) =>
      total + group.names.reduce((sum, name) => sum + name.wines.length, 0),
    0,
  );
  const activeQuery = validQuery(query);
  const activeProducer = producer === allProducers ? undefined : producer;
  // A producer from the URL that is not in the list stays selectable as it is.
  const producerNames =
    activeProducer && !producers?.includes(activeProducer)
      ? [activeProducer, ...(producers ?? [])]
      : (producers ?? []);

  return (
    <section
      aria-labelledby="wines-heading"
      className="flex flex-col gap-5 rounded-md border border-border bg-surface p-6"
    >
      <h2
        id="wines-heading"
        className="flex items-center gap-3 text-lg font-medium"
      >
        <span
          aria-hidden="true"
          className="grid size-6 place-items-center rounded-full bg-primary text-sm text-primary-foreground"
        >
          2
        </span>
        Wines — type a quantity to add it
      </h2>
      <div className="max-w-md">
        <WineSearch text={search.text} onChange={search.change} />
      </div>
      <div className="max-w-md">
        <Field
          id="wine-filter"
          label="Show"
          help="Type a letter to jump to a producer in the list, then press Tab to reach the first quantity."
        >
          {(controlProps) => (
            <Select
              {...controlProps}
              ref={producerRef}
              value={producer}
              onChange={(event) => onProducerChange(event.target.value)}
            >
              <option value={allProducers}>All producers</option>
              {producerNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {producers === null && (
          <p className="mt-1 text-sm text-muted">
            The producer list could not be loaded.
          </p>
        )}
      </div>
      {sku && !hasError && (
        <SkuNote
          sku={sku}
          found={groups.length > 0}
          onShowAll={onShowAllWines}
        />
      )}
      <p role="status" className="text-sm">
        {statusMessage}
      </p>
      {hasError ? (
        <p role="alert" className="text-danger">
          Wines could not be loaded. Try searching again.
        </p>
      ) : invalidCursor ? (
        <InvalidWineCursor
          href={pageHref(null)}
          onClick={() => setFocusCursor('')}
        />
      ) : groups.length === 0 ? (
        sku ? null : activeQuery || activeProducer ? (
          <NoWinesMatch
            query={activeQuery}
            producer={activeProducer}
            onClearSearch={search.clear}
            onClearProducer={() => onProducerChange(allProducers)}
          />
        ) : (
          <p className="text-muted">No wines to show.</p>
        )
      ) : (
        <div
          key={cursor}
          ref={focusCursor === cursor ? focusAtStart : undefined}
          tabIndex={-1}
          aria-busy={isSearching}
          className={`flex flex-col gap-5 focus:outline-none ${isSearching ? 'opacity-60' : ''}`}
        >
          <p className="text-sm text-muted">
            {isSearching
              ? 'Updating wines…'
              : `Showing ${shownCount} ${shownCount === 1 ? 'wine' : 'wines'}`}
          </p>
          {groups.map((group) => (
            <ProducerGroupCard
              key={group.producer}
              group={group}
              lines={lines}
              policy={policy}
              lastTimeQuantities={lastTimeQuantities}
              goTo={goTo}
              onQuantityChange={onQuantityChange}
            />
          ))}
          <WinesPager
            nextCursor={nextCursor}
            hasCursor={cursor !== ''}
            pageHref={pageHref}
            onNavigate={setFocusCursor}
          />
        </div>
      )}
    </section>
  );
}
