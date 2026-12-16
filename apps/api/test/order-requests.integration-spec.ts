import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { orderRequestSchema } from '@vintner/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { createDataSourceOptions } from '../src/database/database.config.js';
import { CustomersService } from '../src/customers/customers.service.js';
import {
  Customer,
  OrderRequest,
  OrderRequestItem,
  SalesRep,
  Settings,
  Wine,
} from '../src/database/entities/index.js';
import { SalesRepsService } from '../src/sales-reps/sales-reps.service.js';
import { WinesService } from '../src/wines/wines.service.js';
import { OrderRequestsService } from '../src/order-requests/order-requests.service.js';
import { InventoryPolicyService } from '../src/settings/inventory-policy.service.js';
import type { InventoryPolicy } from '../src/database/entities/order-request.entity.js';
import { DEV_SALES_REP_ID } from '../src/database/seed/seed-data.js';
import { seedOrderData, validBody } from './order-request-fixtures.js';

describe('order requests service', () => {
  let container: StartedPostgreSqlContainer;
  let dataSource: DataSource;
  let policies: InventoryPolicyService;
  let service: OrderRequestsService;
  let data: Awaited<ReturnType<typeof seedOrderData>>;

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
    policies = new InventoryPolicyService(dataSource.getRepository(Settings));
    service = new OrderRequestsService(
      dataSource,
      dataSource.getRepository(OrderRequest),
      dataSource.getRepository(OrderRequestItem),
      policies,
      new CustomersService(dataSource.getRepository(Customer)),
      new SalesRepsService(dataSource.getRepository(SalesRep)),
      new WinesService(dataSource.getRepository(Wine)),
    );
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
    await container?.stop();
  });

  beforeEach(async () => {
    data = await seedOrderData(dataSource);
  });

  const parse = (lines: { wineId: string; quantity: number }[]) =>
    orderRequestSchema.parse(validBody(data.customer.id, lines));
  const count = async () =>
    Number(
      (await dataSource.query('SELECT count(*) FROM order_request'))[0].count,
    );

  it('creates one row for many parallel saves with the same key', async () => {
    const key = randomUUID();
    const body = parse([{ wineId: data.plenty.id, quantity: 2 }]);

    const results = await Promise.all(
      Array.from({ length: 30 }, () =>
        service.save(key, body, DEV_SALES_REP_ID),
      ),
    );

    expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(await count()).toBe(1);
  });

  // The stored hash is the literal hashBody gave for this body before salesRepId
  // existed (computed from the old code), so a retry across the deploy is a duplicate.
  it("still treats a rep's retry of a request saved before admins chose reps as a duplicate", async () => {
    const key = '11111111-1111-4111-8111-111111111111';
    const body = parse([
      { wineId: 'b0000000-0000-4000-8000-000000000002', quantity: 2 },
      { wineId: 'b0000000-0000-4000-8000-000000000001', quantity: 1 },
    ]);
    await dataSource.getRepository(OrderRequest).insert({
      idempotencyKey: key,
      requestHash:
        '9454222aa464b1e6351f1b9fb6082ed77dd49ec974a7a70d4027bdac0c7623dc',
      customerId: data.customer.id,
      salesRepId: DEV_SALES_REP_ID,
      contactName: 'Ana',
      phone: '+34 600 111 222',
      notes: 'Call back',
      inventoryPolicy: 'strict' as InventoryPolicy,
    });

    // The hash was computed with customerId in upper case; hashing lowercases it.
    const again = await service.save(
      key,
      { ...body, customerId: 'C0000000-0000-4000-8000-000000000001' },
      DEV_SALES_REP_ID,
    );
    expect(again.duplicate).toBe(true);
  });

  it('refuses the same key for another rep, in any letter case of the same rep it is a duplicate', async () => {
    const other = await dataSource
      .getRepository(SalesRep)
      .save({ name: 'Other', email: 'other@example.com' });
    const key = randomUUID();
    const lines = [{ wineId: data.plenty.id, quantity: 2 }];
    const forRep = (id: string) => ({ ...parse(lines), salesRepId: id });

    const first = await service.save(key, forRep(other.id), other.id);
    const sameRep = await service.save(
      key,
      forRep(other.id.toUpperCase()),
      other.id,
    );
    expect(sameRep).toEqual({ ...first, duplicate: true });
    await expect(
      service.save(key, forRep(DEV_SALES_REP_ID), DEV_SALES_REP_ID),
    ).rejects.toMatchObject({ response: { reason: 'idempotency_key_reused' } });
    expect(await count()).toBe(1);
  });

  it('rejects an unknown sales rep and saves nothing', async () => {
    const missing = randomUUID();
    await expect(
      service.save(
        randomUUID(),
        {
          ...parse([{ wineId: data.plenty.id, quantity: 1 }]),
          salesRepId: missing,
        },
        missing,
      ),
    ).rejects.toMatchObject({ response: { reason: 'unknown_sales_rep' } });
    expect(await count()).toBe(0);
  });

  it('treats the same key in another letter case as the same key', async () => {
    const key = randomUUID();
    const body = parse([{ wineId: data.plenty.id, quantity: 2 }]);
    await service.save(key, body, DEV_SALES_REP_ID);
    const again = await service.save(key.toUpperCase(), body, DEV_SALES_REP_ID);
    expect(again.duplicate).toBe(true);
  });

  it('saves different keys in parallel as separate requests', async () => {
    const body = parse([{ wineId: data.plenty.id, quantity: 2 }]);
    await Promise.all(
      Array.from({ length: 10 }, () =>
        service.save(randomUUID(), body, DEV_SALES_REP_ID),
      ),
    );
    expect(await count()).toBe(10);
  });

  it('keeps the policy row from changing until a save transaction ends', async () => {
    let changed = false;
    await dataSource.transaction(async (manager) => {
      await policies.get(manager, 'pessimistic_read');
      const update = policies.set('flexible').then(() => {
        changed = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(changed).toBe(false);
      // Another reader is not blocked by the share lock.
      expect((await policies.get()).policy).toBe('strict');
      // The update runs once this transaction commits.
      queueMicrotask(() => void update);
    });
    await vi.waitFor(() => expect(changed).toBe(true));
    expect((await policies.get()).policy).toBe('flexible');
  });

  it('lists and counts saved requests, newest first, each with its lines', async () => {
    expect(await service.list({ limit: 50 })).toEqual({
      items: [],
      nextCursor: null,
    });
    expect(await service.count()).toEqual({ count: 0 });

    const lines = [
      { wineId: data.plenty.id, quantity: 2 },
      { wineId: data.few.id, quantity: 1 },
    ];
    const saved = [];
    for (let i = 0; i < 5; i++)
      saved.push(
        await service.save(randomUUID(), parse(lines), DEV_SALES_REP_ID),
      );

    const { items: list } = await service.list({ limit: 50 });
    expect(list.map((r) => r.id)).toEqual(saved.map((r) => r.id).reverse());
    expect(list.every((r) => r.lines.length === 2)).toBe(true);
    expect(await service.count()).toEqual({ count: 5 });
  });
});
