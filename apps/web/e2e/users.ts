import { resolve } from 'node:path';

// Seeded users (apps/api seed-data). All share SEED_USER_PASSWORD.
export const users = {
  rep: {
    email: 'marta.lindqvist@vintner.example',
    name: 'Marta Lindqvist',
    roleLabel: 'Sales rep',
  },
  admin: {
    email: 'admin@vintner.example',
    name: 'Admin',
    roleLabel: 'Admin',
  },
};
export type Role = keyof typeof users;

export const authFile = (role: Role) =>
  resolve(__dirname, '.auth', `${role}.json`);

export function seedPassword() {
  const password = process.env.SEED_USER_PASSWORD;
  if (!password) throw new Error('SEED_USER_PASSWORD is not set.');
  return password;
}
