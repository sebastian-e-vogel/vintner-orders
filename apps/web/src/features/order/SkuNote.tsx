import { Button } from '@/components/ui/Button';

type SkuNoteProps = {
  sku: string;
  // False when no wine has this SKU.
  found: boolean;
  onShowAll: () => void;
};

export function SkuNote({ sku, found, onShowAll }: SkuNoteProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm text-muted">
        {found ? `Showing ${sku}` : `No wine with SKU ${sku}.`}
      </p>
      <Button type="button" variant="secondary" onClick={onShowAll}>
        Show all wines
      </Button>
    </div>
  );
}
