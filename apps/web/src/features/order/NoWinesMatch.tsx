import { Button } from '@/components/ui/Button';

type NoWinesMatchProps = {
  // At least one of query and producer is set.
  query?: string;
  producer?: string;
  onClearSearch: () => void;
  onClearProducer: () => void;
};

export function NoWinesMatch({
  query,
  producer,
  onClearSearch,
  onClearProducer,
}: NoWinesMatchProps) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-muted">
        No wines match
        {query && <> &ldquo;{query}&rdquo;</>}
        {query && producer && ' from'}
        {producer && <> the producer &ldquo;{producer}&rdquo;</>}.
      </p>
      <div className="flex flex-wrap gap-3">
        {query && (
          <Button type="button" variant="secondary" onClick={onClearSearch}>
            Clear search
          </Button>
        )}
        {producer && (
          <Button type="button" variant="secondary" onClick={onClearProducer}>
            Show all producers
          </Button>
        )}
      </div>
    </div>
  );
}
