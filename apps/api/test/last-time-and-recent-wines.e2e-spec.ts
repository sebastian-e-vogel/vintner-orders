import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { lastTimeResponseSchema, wineListSchema } from '@vintner/contracts';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import {
  Customer,
  HistoricalOrder,
  HistoricalOrderItem,
  SalesRep,
  Wine,
} from '../src/database/entities/index.js';
import { DEV_SALES_REP_ID } from '../src/database/seed/seed-data.js';
import { createUserWithSession } from './auth-fixtures.js';

const CUSTOMER = '00000000-0000-4000-8000-000000000800';
const WINE = '00000000-0000-4000-8000-000000000001';

describe('Last time and recent wines (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let session: Awaited<ReturnType<typeof createUserWithSession>>;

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
    await dataSource.query('TRUNCATE wine, customer, sales_rep CASCADE');
    await dataSource.getRepository(SalesRep).save({
      id: DEV_SALES_REP_ID,
      name: 'Marta',
      email: 'm@example.com',
    });
    await dataSource.getRepository(Customer).save({
      id: CUSTOMER,
      name: 'Taverna',
      contactName: 'Ana',
      email: 'a@example.com',
      phone: '555-0100',
    });
    await dataSource.getRepository(Wine).save({
      id: WINE,
      name: 'Barolo',
      producer: 'Conterno',
      vintage: null,
      region: 'Barolo',
      sizeMl: 750,
      sku: 'SKU-1',
      available: 8,
    });
    session = await createUserWithSession(app);
  });

  const server = () =>
    request.agent(app.getHttpServer()).set('Cookie', session.cookie);

  describe('GET /customers/:id/last-time', () => {
    it('returns null when the customer has no history', async () => {
      const res = await server()
        .get(`/customers/${CUSTOMER}/last-time`)
        .expect(200);
      expect(res.text).toBe('null');
    });

    it('returns 404 for an unknown customer', async () => {
      await server()
        .get('/customers/00000000-0000-4000-8000-000000000999/last-time')
        .expect(404);
    });

    it('returns 400 for a malformed customer id', async () => {
      const res = await server()
        .get('/customers/not-a-uuid/last-time')
        .expect(400);
      expect(res.body.reason).toBe('invalid_request');
      expect(res.body.fieldErrors).toHaveProperty('body');
    });

    it('returns the last order in the contract shape', async () => {
      const orderId = '00000000-0000-4000-8000-000000000700';
      await dataSource.getRepository(HistoricalOrder).save({
        id: orderId,
        customerId: CUSTOMER,
        salesRepId: DEV_SALES_REP_ID,
        orderedAt: new Date('2026-01-02T10:00:00Z'),
      });
      await dataSource
        .getRepository(HistoricalOrderItem)
        .save({ orderId, wineId: WINE, quantity: 6 });

      const res = await server()
        .get(`/customers/${CUSTOMER}/last-time`)
        .expect(200);

      expect(res.body).toEqual({
        kind: 'order',
        at: '2026-01-02T10:00:00.000Z',
        salesRepName: 'Marta',
        items: [
          {
            quantity: 6,
            wine: {
              id: WINE,
              name: 'Barolo',
              producer: 'Conterno',
              vintage: null,
              region: 'Barolo',
              sizeMl: 750,
              sku: 'SKU-1',
              available: 8,
            },
          },
        ],
      });
      expect(lastTimeResponseSchema.safeParse(res.body).success).toBe(true);
    });
  });

  describe('GET /recent-wines', () => {
    it('returns an empty list without history', async () => {
      await server().get('/recent-wines').expect(200).expect([]);
    });

    const orderFor = async (salesRepId: string, orderId: string) => {
      await dataSource.getRepository(HistoricalOrder).save({
        id: orderId,
        customerId: CUSTOMER,
        salesRepId,
        orderedAt: new Date('2026-01-02T10:00:00Z'),
      });
      await dataSource
        .getRepository(HistoricalOrderItem)
        .save({ orderId, wineId: WINE, quantity: 6 });
    };

    it('returns the wines of the signed-in rep in the contract shape', async () => {
      await orderFor(
        session.salesRep!.id,
        '00000000-0000-4000-8000-000000000700',
      );

      const res = await server().get('/recent-wines').expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({ id: WINE, available: 8 });
      expect(wineListSchema.safeParse(res.body).success).toBe(true);
    });

    it('gives each rep their own wines', async () => {
      await orderFor(
        session.salesRep!.id,
        '00000000-0000-4000-8000-000000000700',
      );
      const other = await createUserWithSession(app);

      const res = await request(app.getHttpServer())
        .get('/recent-wines')
        .set('Cookie', other.cookie)
        .expect(200);

      expect(res.body).toEqual([]);
    });

    describe('as an admin', () => {
      let admin: Awaited<ReturnType<typeof createUserWithSession>>;
      beforeEach(async () => {
        admin = await createUserWithSession(app, { role: 'admin' });
        await orderFor(
          session.salesRep!.id,
          '00000000-0000-4000-8000-000000000700',
        );
      });
      const get = (query = '') =>
        request(app.getHttpServer())
          .get(`/recent-wines${query}`)
          .set('Cookie', admin.cookie);

      it("returns the chosen rep's wines", async () => {
        const res = await get(`?salesRepId=${session.salesRep!.id}`).expect(
          200,
        );
        expect(res.body.map((wine: { id: string }) => wine.id)).toEqual([WINE]);
        const other = await createUserWithSession(app);
        await get(`?salesRepId=${other.salesRep!.id}`).expect(200).expect([]);
      });

      it('returns an empty list without salesRepId', async () => {
        await get().expect(200).expect([]);
      });

      it('returns 404 for an unknown rep', async () => {
        await get('?salesRepId=00000000-0000-4000-8000-000000000999').expect(
          404,
        );
      });

      it('returns 400 for a salesRepId that is not a UUID', async () => {
        const res = await get('?salesRepId=nope').expect(400);
        expect(res.body.fieldErrors).toHaveProperty('salesRepId');
      });
    });

    it('returns 400 for a rep that sends salesRepId, even its own', async () => {
      const res = await server()
        .get(`/recent-wines?salesRepId=${session.salesRep!.id}`)
        .expect(400);
      expect(res.body.fieldErrors).toHaveProperty('salesRepId');
    });
  });
});
