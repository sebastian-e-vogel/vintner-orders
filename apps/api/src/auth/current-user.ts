import type { CurrentUser } from '@vintner/contracts';
import type { AppUser } from '../database/entities/index.js';

export const toCurrentUser = (user: AppUser): CurrentUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  salesRepId: user.salesRepId,
});
