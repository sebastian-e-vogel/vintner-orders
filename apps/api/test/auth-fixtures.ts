import { randomUUID } from 'node:crypto';
import { PasswordHasher, SessionService } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppUser, SalesRep } from '../src/database/entities/index.js';

// Cheap scrypt cost: pass to `overrideProvider(PasswordHasher).useValue(...)` in e2e tests.
export const testPasswordHasher = new PasswordHasher({ logN: 10 });

export const TEST_PASSWORD = 'correct horse battery staple';

/** A user (a sales_rep user with its own sales rep, or an admin) and a valid session cookie for it. */
export async function createUserWithSession(
  app: INestApplication,
  { role = 'sales_rep' }: { role?: 'sales_rep' | 'admin' } = {},
) {
  const dataSource = app.get<DataSource>(getDataSourceToken());
  const salesRep =
    role === 'sales_rep'
      ? await dataSource.getRepository(SalesRep).save({
          name: 'Test Rep',
          email: `rep-${randomUUID()}@test.example`,
        })
      : null;
  const user = await dataSource.getRepository(AppUser).save({
    email: `user-${randomUUID()}@test.example`,
    name: 'Test User',
    passwordHash: await testPasswordHasher.hash(TEST_PASSWORD),
    role,
    salesRepId: salesRep?.id ?? null,
  });
  const issued = await app.get(SessionService).create(user.id);
  // `name=token` is all a client sends back.
  const cookie = issued.cookie.split(';')[0];
  return { user, salesRep, cookie, sessionId: issued.session.id };
}
