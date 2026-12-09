import { Button } from '@/components/ui/Button';
import { signOut } from './actions';
import { getCurrentUser } from './api';

const roleLabels = { sales_rep: 'Sales rep', admin: 'Admin' };

export async function UserMenu() {
  const user = await getCurrentUser();
  return (
    <div className="flex items-center gap-3 text-sm">
      <span>
        {user.name}{' '}
        <span className="text-muted">({roleLabels[user.role]})</span>
      </span>
      <form action={signOut}>
        <Button type="submit" variant="secondary" size="sm">
          Sign out
        </Button>
      </form>
    </div>
  );
}
