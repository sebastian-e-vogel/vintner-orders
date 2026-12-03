import { Button } from '@/components/ui/Button';

type NoWinesMatchProps = {
  query: string;
  onClear: () => void;
};

export function NoWinesMatch({ query, onClear }: NoWinesMatchProps) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-muted">No wines match &ldquo;{query}&rdquo;.</p>
      <Button type="button" variant="secondary" onClick={onClear}>
        Clear search
      </Button>
    </div>
  );
}
