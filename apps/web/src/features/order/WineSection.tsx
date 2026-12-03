'use client';

import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import type { InventoryPolicy } from '@/lib/inventoryPolicy';
import {
  allProducers,
  groupByProducer,
  producerOptions,
} from './groupByProducer';
import type { GoTo } from './goTo';
import { NoWinesMatch } from './NoWinesMatch';
import { ProducerGroupCard } from './ProducerGroupCard';
import { validQuery } from './searchQuery';
import { useWineSearch } from './useWineSearch';
import { WineSearch } from './WineSearch';
import type { Wine } from '@vintner/contracts';

type WineSectionProps = {
  wines: Wine[];
  lines: Record<string, string>;
  policy: InventoryPolicy;
  lastTimeQuantities: Record<string, number>;
  // Latest add message, announced to screen readers.
  statusMessage: string;
  // The ?q= from the URL as typed, and whether a new search is loading.
  query: string;
  isSearching: boolean;
  // True when the wines could not be loaded.
  hasError: boolean;
  producer: string;
  producerRef?: React.Ref<HTMLSelectElement>;
  goTo?: GoTo;
  // Called with the trimmed text once typing stops; '' clears the search.
  onSearchChange: (query: string) => void;
  onProducerChange: (producer: string) => void;
  onQuantityChange: (wineId: string, quantityText: string) => void;
};

export function WineSection({
  wines,
  lines,
  policy,
  lastTimeQuantities,
  statusMessage,
  query,
  isSearching,
  hasError,
  producer,
  producerRef,
  goTo,
  onSearchChange,
  onProducerChange,
  onQuantityChange,
}: WineSectionProps) {
  const groups = groupByProducer(wines, producer);
  const search = useWineSearch(query, onSearchChange);
  const shownCount = groups.reduce(
    (total, group) =>
      total + group.names.reduce((sum, name) => sum + name.wines.length, 0),
    0,
  );
  const activeQuery = validQuery(query);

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
              {producerOptions(wines).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <p role="status" className="text-sm">
        {statusMessage}
      </p>
      {hasError ? (
        <p role="alert" className="text-danger">
          Wines could not be loaded. Try searching again.
        </p>
      ) : groups.length === 0 ? (
        activeQuery ? (
          <NoWinesMatch query={activeQuery} onClear={search.clear} />
        ) : (
          <p className="text-muted">No wines to show.</p>
        )
      ) : (
        <div
          aria-busy={isSearching}
          className={`flex flex-col gap-5 ${isSearching ? 'opacity-60' : ''}`}
        >
          <p className="text-sm text-muted">
            {isSearching ? 'Updating wines…' : `Showing 1–${shownCount}`}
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
        </div>
      )}
    </section>
  );
}
