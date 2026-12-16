import { connection } from 'next/server';
import { PageHeading } from '@/components/PageHeading';
import { getCurrentUser } from '@/features/auth/api';
import { getSavedRequestCount } from '@/features/requests/api';
import { InventoryPolicyForm } from '@/features/settings/InventoryPolicyForm';
import { InventoryPolicyReadOnly } from '@/features/settings/InventoryPolicyReadOnly';
import { getInventoryPolicy } from '@/features/settings/api';
import { saveInventoryPolicy } from '@/features/settings/actions';

export default async function SettingsPage() {
  await connection();
  const [user, { policy, changedAt }, savedRequestCount] = await Promise.all([
    getCurrentUser(),
    getInventoryPolicy(),
    getSavedRequestCount(),
  ]);

  return (
    <>
      <PageHeading>Inventory policy</PageHeading>
      <p className="mt-2 text-muted">
        One setting for the whole company. It decides whether a request can be
        saved when a wine is requested above its available stock.
      </p>
      {user.role === 'admin' ? (
        <InventoryPolicyForm
          currentPolicy={policy}
          changedAt={changedAt}
          savedRequestCount={savedRequestCount}
          onSave={saveInventoryPolicy}
        />
      ) : (
        <InventoryPolicyReadOnly policy={policy} changedAt={changedAt} />
      )}
    </>
  );
}
