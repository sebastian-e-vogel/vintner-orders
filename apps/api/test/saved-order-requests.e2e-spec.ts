import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  savedRequestCountSchema,
  savedRequestPageSchema,
} from '@vintner/contracts';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { OrderRequest } from '../src/database/entities/index.js';
import { seedOrderData, validBody } from './order-request-fixtures.js';

describe('GET /order-requests and /order-requests/count (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let data: Awaited<ReturnType<typeof seedOrderData>>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    data = await seedOrderData(dataSource, 'flexible');
  });

  const save = (lines: { wineId: string; quantity: number }[]) =>
    request(app.getHttpServer())
      .post('/order-requests')
      .set('Idempotency-Key', randomUUID())
      .send(validBody(data.customer.id, lines))
      .expect(201)
      .then((res) => res.body.id as string);

  const ids = (body: { items: { id: string }[] }) =>
    body.items.map((r) => r.id);

  it('returns an empty list and count 0 when nothing is saved', async () => {
    const list = await request(app.getHttpServer())
      .get('/order-requests')
      .expect(200);
    const count = await request(app.getHttpServer())
      .get('/order-requests/count')
      .expect(200);

    expect(list.body).toEqual({ items: [], nextCursor: null });
    expect(count.body).toEqual({ count: 0 });
  });

  it('lists requests newest first with customer, rep and lines', async () => {
    const first = await save([{ wineId: data.few.id, quantity: 5 }]);
    const second = await save([
      { wineId: data.plenty.id, quantity: 2 },
      { wineId: data.none.id, quantity: 1 },
    ]);
    const older = await dataSource
      .getRepository(OrderRequest)
      .findOneByOrFail({ id: first });
    await dataSource
      .getRepository(OrderRequest)
      .update(
        { id: first },
        { createdAt: new Date(older.createdAt.getTime() - 1000) },
      );

    const res = await request(app.getHttpServer())
      .get('/order-requests')
      .expect(200);
    const count = await request(app.getHttpServer())
      .get('/order-requests/count')
      .expect(200);

    expect(savedRequestPageSchema.safeParse(res.body).success).toBe(true);
    expect(ids(res.body)).toEqual([second, first]);
    expect(count.body).toEqual({ count: 2 });
    expect(savedRequestCountSchema.safeParse(count.body).success).toBe(true);

    const wine = ({
      id,
      name,
      producer,
      vintage,
      region,
      sizeMl,
      sku,
    }: typeof data.few) => ({
      id,
      name,
      producer,
      vintage,
      region,
      sizeMl,
      sku,
    });
    expect(res.body.items[0]).toEqual({
      id: second,
      createdAt: expect.any(String),
      policy: 'flexible',
      contactName: 'Ana',
      phone: '+34 600 111 222',
      notes: 'Call back',
      salesRepName: 'Rep',
      customer: { name: 'Wine Bar', contactName: 'Ana' },
      lines: [
        {
          wine: wine(data.plenty),
          quantity: 2,
          availableAtSave: 10,
          shortBy: 0,
        },
        { wine: wine(data.none), quantity: 1, availableAtSave: 0, shortBy: 1 },
      ],
    });
    expect(res.body.items[1].lines).toEqual([
      { wine: wine(data.few), quantity: 5, availableAtSave: 3, shortBy: 2 },
    ]);
  });

  it('keeps availableAtSave when the stock changes afterwards', async () => {
    await save([{ wineId: data.few.id, quantity: 2 }]);
    await dataSource.query('UPDATE wine SET available = 100');

    const res = await request(app.getHttpServer())
      .get('/order-requests')
      .expect(200);
    expect(res.body.items[0].lines[0]).toMatchObject({
      availableAtSave: 3,
      shortBy: 0,
    });
  });

  it('breaks a createdAt tie with the highest id', async () => {
    const saved = [await save([{ wineId: data.few.id, quantity: 1 }])];
    saved.push(await save([{ wineId: data.few.id, quantity: 1 }]));
    saved.push(await save([{ wineId: data.few.id, quantity: 1 }]));
    await dataSource.query('UPDATE order_request SET created_at = now()');

    const res = await request(app.getHttpServer())
      .get('/order-requests')
      .expect(200);
    expect(ids(res.body)).toEqual(saved.sort().reverse());
  });

  const page = (query: string) =>
    request(app.getHttpServer()).get(`/order-requests?${query}`);

  it('walks every page once, with ties and a request saved meanwhile', async () => {
    const saved: string[] = [];
    for (let n = 0; n < 5; n++) {
      saved.push(await save([{ wineId: data.few.id, quantity: 1 }]));
    }
    await dataSource.query('UPDATE order_request SET created_at = now()');
    const expected = [...saved].sort().reverse();

    const first = await page('limit=2').expect(200);
    expect(ids(first.body)).toEqual(expected.slice(0, 2));
    expect(first.body.nextCursor).toBe(expected[1]);

    // Newer than everything: must not show up on later pages.
    await save([{ wineId: data.few.id, quantity: 1 }]);

    const second = await page(`limit=2&cursor=${first.body.nextCursor}`).expect(
      200,
    );
    expect(ids(second.body)).toEqual(expected.slice(2, 4));
    const last = await page(`limit=2&cursor=${second.body.nextCursor}`).expect(
      200,
    );
    expect(ids(last.body)).toEqual(expected.slice(4));
    expect(last.body.nextCursor).toBeNull();
  });

  it('returns nextCursor null when the page is exactly full and last', async () => {
    await save([{ wineId: data.few.id, quantity: 1 }]);
    await save([{ wineId: data.few.id, quantity: 1 }]);
    const res = await page('limit=2').expect(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.nextCursor).toBeNull();
  });

  it.each(['limit=0', 'limit=101', 'limit=abc', 'cursor=not-a-uuid'])(
    'rejects %s with 400',
    async (query) => {
      const res = await page(query).expect(400);
      expect(res.body.reason).toBe('invalid_request');
    },
  );

  it('rejects an unknown cursor with 400', async () => {
    const res = await page(`cursor=${randomUUID()}`).expect(400);
    expect(res.body).toEqual({
      reason: 'invalid_request',
      fieldErrors: { cursor: 'Unknown cursor' },
    });
  });
});
