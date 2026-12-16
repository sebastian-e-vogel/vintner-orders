import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { DataSource } from 'typeorm';
import { Wine } from '../src/database/entities/index.js';
import { DEV_SALES_REP_ID } from '../src/database/seed/seed-data.js';
import { RecentWinesService } from '../src/wines/recent-wines.service.js';
import { createDataSourceOptions } from '../src/database/database.config.js';
import { PasswordHasher } from '@nestjs/authentication';
import {
  seedDatabase,
  seedPasswordFromEnv,
} from '../src/database/seed/seed.js';

describe('development seed', () => {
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

  const snapshot = async () => ({
    counts: (
      await dataSource.query(`SELECT
        (SELECT count(*) FROM sales_rep)::int AS sales_reps,
        (SELECT count(*) FROM wine)::int AS wines,
        (SELECT count(*) FROM customer)::int AS customers,
        (SELECT count(*) FROM historical_order)::int AS orders,
        (SELECT count(*) FROM historical_order_item)::int AS lines,
        (SELECT count(*) FROM order_request)::int AS requests,
        (SELECT count(*) FROM settings)::int AS settings`)
    )[0],
    policy: (
      await dataSource.query(`SELECT inventory_policy FROM settings`)
    )[0],
    wines: await dataSource.query(`SELECT * FROM wine ORDER BY sku`),
    customers: await dataSource.query(`SELECT * FROM customer ORDER BY id`),
    orders: await dataSource.query(
      `SELECT o.id, o.customer_id, o.ordered_at, i.id AS item_id, i.wine_id, i.quantity
       FROM historical_order o JOIN historical_order_item i ON i.order_id = o.id
       ORDER BY o.id, i.id`,
    ),
  });

  it('gives identical data when run twice, and clears other app data first', async () => {
    const summary = await seedDatabase(dataSource, 'seed-test-password');
    const first = await snapshot();

    await dataSource.query(
      `INSERT INTO customer (name, contact_name, email, phone) VALUES ('Extra', 'X', 'x@x.example', '1')`,
    );
    expect(await seedDatabase(dataSource, 'seed-test-password')).toEqual(
      summary,
    );
    const second = await snapshot();

    expect(second).toEqual(first);
    expect(first.counts).toEqual({
      sales_reps: 2,
      wines: 18,
      customers: 4,
      orders: 8,
      lines: summary.orderLines,
      requests: 0,
      settings: 1,
    });
    expect(first.policy.inventory_policy).toBe('strict');
    expect(
      first.wines.filter((w: any) => w.available === 0).length,
    ).toBeGreaterThan(0);
    expect(
      new Set(first.orders.map((o: any) => o.customer_id)).size,
    ).toBeGreaterThanOrEqual(2);
    expect(first.orders[0].ordered_at.toISOString()).toBe(
      '2026-01-12T10:15:00.000Z',
    );
  });

  it("gives the second rep orders of their own, older than each customer's newest, with no user", async () => {
    await seedDatabase(dataSource, 'seed-test-password');
    const other = 'a1000000-0000-4000-8000-000000000002';

    const [{ n }] = await dataSource.query(
      'SELECT count(*)::int AS n FROM app_user WHERE sales_rep_id = $1',
      [other],
    );
    expect(n).toBe(0);
    const newer = await dataSource.query(
      `SELECT 1 FROM historical_order o JOIN historical_order m
         ON m.customer_id = o.customer_id AND m.sales_rep_id <> o.sales_rep_id
       WHERE o.sales_rep_id = $1 AND o.ordered_at > m.ordered_at`,
      [other],
    );
    expect(newer).toEqual([]);
    const recentWines = new RecentWinesService(dataSource.getRepository(Wine));
    const theirs = (await recentWines.list(other)).map((w) => w.sku);
    const marta = (await recentWines.list(DEV_SALES_REP_ID)).map((w) => w.sku);

    expect(theirs.length).toBeGreaterThan(0);
    expect(theirs.some((sku) => !marta.includes(sku))).toBe(true);
  });

  it('refuses to run when NODE_ENV is production and leaves data alone', async () => {
    await seedDatabase(dataSource, 'seed-test-password');
    const before = await snapshot();
    vi.stubEnv('NODE_ENV', 'production');
    try {
      await expect(
        seedDatabase(dataSource, 'seed-test-password'),
      ).rejects.toThrow(/production/);
    } finally {
      vi.unstubAllEnvs();
    }
    expect(await snapshot()).toEqual(before);
  });

  it('creates a rep user for the current rep and an admin, both with the seed password', async () => {
    await seedDatabase(dataSource, 'seed-test-password');

    const users: {
      email: string;
      role: string;
      sales_rep_id: string | null;
      password_hash: string;
    }[] = await dataSource.query(
      'SELECT email, role, sales_rep_id, password_hash FROM app_user ORDER BY role',
    );

    expect(users.map(({ email, role }) => ({ email, role }))).toEqual([
      { email: 'admin@vintner.example', role: 'admin' },
      { email: 'marta.lindqvist@vintner.example', role: 'sales_rep' },
    ]);
    expect(users[0].sales_rep_id).toBeNull();
    expect(users[1].sales_rep_id).toBe('a1000000-0000-4000-8000-000000000001');
    const hasher = new PasswordHasher();
    for (const user of users) {
      expect(
        await hasher.verify('seed-test-password', user.password_hash),
      ).toBe(true);
    }
  });

  it('fails with a clear message when SEED_USER_PASSWORD is missing', () => {
    expect(() => seedPasswordFromEnv({})).toThrow(/SEED_USER_PASSWORD/);
    expect(() => seedPasswordFromEnv({ SEED_USER_PASSWORD: '' })).toThrow(
      /SEED_USER_PASSWORD/,
    );
    expect(seedPasswordFromEnv({ SEED_USER_PASSWORD: 'pw' })).toBe('pw');
  });
});
