import { createHash, randomUUID } from 'node:crypto';
import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { DataSource } from 'typeorm';
import { PostgresSessionStore } from '../src/auth/postgres-session.store.js';
import { createDataSourceOptions } from '../src/database/database.config.js';
import {
  AppSession,
  AppUser,
  SalesRep,
} from '../src/database/entities/index.js';

describe('session store and app_user constraints', () => {
  let container: StartedPostgreSqlContainer;
  let dataSource: DataSource;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:18').start();
    dataSource = new DataSource(
      createDataSourceOptions({
        POSTGRES_HOST: container.getHost(),
        POSTGRES_PORT: container.getPort(),
        POSTGRES_USER: container.getUsername(),
        POSTGRES_PASSWORD: container.getPassword(),
        POSTGRES_DB: container.getDatabase(),
      }),
    );
    await dataSource.initialize();
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
    await container?.stop();
  });

  const newRep = (n = randomUUID()) =>
    dataSource
      .getRepository(SalesRep)
      .save({ name: 'Rep', email: `rep-${n}@x.example` });

  const newUser = (overrides: Partial<AppUser> = {}) =>
    dataSource.getRepository(AppUser).save({
      email: `u-${randomUUID()}@x.example`,
      name: 'User',
      passwordHash: 'hash',
      role: 'admin',
      salesRepId: null,
      ...overrides,
    });

  describe('app_user constraints', () => {
    it('accepts a rep with a sales rep and an admin without one', async () => {
      const rep = await newRep();
      await expect(
        newUser({ role: 'sales_rep', salesRepId: rep.id }),
      ).resolves.toBeDefined();
      await expect(newUser({ role: 'admin' })).resolves.toBeDefined();
    });

    it('rejects a rep without a sales rep', async () => {
      await expect(
        newUser({ role: 'sales_rep', salesRepId: null }),
      ).rejects.toThrow(/CHK_app_user_rep_has_sales_rep/);
    });

    it('rejects an admin with a sales rep', async () => {
      const rep = await newRep();
      await expect(
        newUser({ role: 'admin', salesRepId: rep.id }),
      ).rejects.toThrow(/CHK_app_user_rep_has_sales_rep/);
    });

    it('rejects an unknown role', async () => {
      await expect(newUser({ role: 'reviewer' as never })).rejects.toThrow(
        /CHK_app_user_role/,
      );
    });

    it('rejects a second user for the same rep and a duplicate email', async () => {
      const rep = await newRep();
      await newUser({
        email: 'dup@x.example',
        role: 'sales_rep',
        salesRepId: rep.id,
      });
      await expect(
        newUser({ role: 'sales_rep', salesRepId: rep.id }),
      ).rejects.toThrow(/unique/i);
      await expect(newUser({ email: 'dup@x.example' })).rejects.toThrow(
        /unique/i,
      );
    });

    it('deletes sessions with their user', async () => {
      const user = await newUser();
      await dataSource.getRepository(AppSession).insert({
        id: randomUUID(),
        userId: user.id,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 1000),
        lastActiveAt: new Date(),
        mfa: null,
        metadata: null,
      });
      await dataSource.getRepository(AppUser).delete({ id: user.id });
      expect(
        await dataSource.getRepository(AppSession).countBy({ userId: user.id }),
      ).toBe(0);
    });
  });

  // The package ships the rules every SessionStore must meet. Its user ids are arbitrary
  // strings, but ours are uuids with a foreign key: the wrapper maps one to the other.
  describe('PostgresSessionStore contract', () => {
    const create = async () => {
      let source: SessionStore | undefined;
      const storage = {
        registerSource: (s: { sessions?: SessionStore }) => {
          source = s.sessions;
        },
      } as unknown as AuthenticationStorage;
      new PostgresSessionStore(dataSource.getRepository(AppSession), storage);
      const store = source!;
      const original = new Map<string, string>();
      const toUuid = (userId: string) => {
        const h = createHash('sha256').update(userId).digest('hex');
        const uuid = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
        original.set(uuid, userId);
        return uuid;
      };
      const back = (record: SessionRecord): SessionRecord => ({
        ...record,
        userId: original.get(record.userId) ?? record.userId,
      });
      return {
        sessions: {
          getSession: async (id) => {
            const record = await store.getSession(id);
            return record && back(record);
          },
          createSession: async (record) => {
            const userId = toUuid(record.userId);
            await dataSource.query(
              `INSERT INTO app_user (id, email, name, password_hash, role)
               VALUES ($1, $2, 'U', 'h', 'admin') ON CONFLICT DO NOTHING`,
              [userId, `${userId}@x.example`],
            );
            return store.createSession({ ...record, userId });
          },
          touchSession: (id, at) => store.touchSession(id, at),
          deleteSession: (id) => store.deleteSession(id),
          listUserSessions: async (userId) =>
            (await store.listUserSessions(toUuid(userId))).map(back),
          deleteUserSessions: (userId) =>
            store.deleteUserSessions(toUuid(userId)),
        } satisfies SessionStore,
      };
    };

    // The contract cases are plain async functions, so they are registered one by one.
    for (const c of authenticationStoreContract(create, {
      contracts: ['sessions'],
      concurrent: true,
    })) {
      it(c.name, () => c.run());
    }
  });
});
