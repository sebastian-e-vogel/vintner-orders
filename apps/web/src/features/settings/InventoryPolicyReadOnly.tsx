import type { InventoryPolicy } from '@/lib/inventoryPolicy';
import { CurrentPolicy } from './CurrentPolicy';

type InventoryPolicyReadOnlyProps = {
  policy: InventoryPolicy;
  changedAt: string;
};

export function InventoryPolicyReadOnly({
  policy,
  changedAt,
}: InventoryPolicyReadOnlyProps) {
  return (
    <div className="mt-6 flex max-w-[60rem] flex-col gap-3 rounded-md border border-border bg-surface p-6">
      <CurrentPolicy policy={policy} changedAt={changedAt} />
      <p className="text-sm text-muted">
        Only admins can change the inventory policy. Ask an admin if it needs to
        change.
      </p>
    </div>
  );
}
