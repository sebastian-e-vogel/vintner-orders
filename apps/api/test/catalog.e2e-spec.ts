import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import {
  customerListSchema,
  producerListSchema,
  wineListSchema,
} from '@vintner/contracts';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { Customer, Wine } from '../src/database/entities/index.js';

describe('Wine and customer lists (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = app.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await app.close();
  });

  // Each test starts from empty tables; CASCADE clears dependent rows too.
  beforeEach(async () => {
    await dataSource.query('TRUNCATE wine, customer CASCADE');
  });

  const wine = (overrides: Partial<Wine>) => ({
    name: 'Barolo',
    producer: 'Conterno',
    vintage: 2019,
    region: 'Barolo',
    sizeMl: 750,
    sku: 'SKU-1',
    available: 10,
    ...overrides,
  });

  describe('GET /wines', () => {
    it('returns an empty list when there are no wines', async () => {
      await request(app.getHttpServer()).get('/wines').expect(200).expect([]);
    });

    it('sorts by name, vintage (non-vintage last), size, then sku', async () => {
      await dataSource
        .getRepository(Wine)
        .save([
          wine({ sku: 'f', name: 'Chianti', vintage: null }),
          wine({ sku: 'e', name: 'Barolo', vintage: 2021 }),
          wine({ sku: 'd', name: 'Barolo', vintage: null }),
          wine({ sku: 'c', name: 'Barolo', vintage: 2019, sizeMl: 750 }),
          wine({ sku: 'b', name: 'Barolo', vintage: 2019, sizeMl: 1500 }),
          wine({ sku: 'a', name: 'Barolo', vintage: 2019, sizeMl: 1500 }),
        ]);

      const res = await request(app.getHttpServer()).get('/wines').expect(200);

      expect(res.body.map((w: { sku: string }) => w.sku)).toEqual([
        'c',
        'a',
        'b',
        'e',
        'd',
        'f',
      ]);
    });

    it('returns exactly the contract shape', async () => {
      await dataSource.getRepository(Wine).save(wine({ vintage: null }));

      const res = await request(app.getHttpServer()).get('/wines').expect(200);

      expect(res.body).toEqual([
        {
          id: expect.any(String),
          name: 'Barolo',
          producer: 'Conterno',
          vintage: null,
          region: 'Barolo',
          sizeMl: 750,
          sku: 'SKU-1',
          available: 10,
        },
      ]);
      expect(wineListSchema.safeParse(res.body).success).toBe(true);
    });
  });

  describe('GET /wines/producers', () => {
    it('returns an empty list when there are no wines', async () => {
      await request(app.getHttpServer())
        .get('/wines/producers')
        .expect(200)
        .expect([]);
    });

    it('returns each producer once, sorted, including non-vintage only producers', async () => {
      await dataSource
        .getRepository(Wine)
        .save([
          wine({ sku: 'a', producer: 'Rinaldi' }),
          wine({ sku: 'b', producer: 'Conterno' }),
          wine({ sku: 'c', producer: 'Rinaldi', vintage: 2020 }),
          wine({ sku: 'd', producer: 'Bollinger', vintage: null }),
          wine({ sku: 'e', producer: 'Bollinger', vintage: null }),
        ]);

      const res = await request(app.getHttpServer())
        .get('/wines/producers')
        .expect(200);

      expect(res.body).toEqual(['Bollinger', 'Conterno', 'Rinaldi']);
      expect(producerListSchema.safeParse(res.body).success).toBe(true);
    });
  });

  describe('GET /customers', () => {
    it('returns an empty list when there are no customers', async () => {
      await request(app.getHttpServer())
        .get('/customers')
        .expect(200)
        .expect([]);
    });

    it('returns the contract shape sorted by name', async () => {
      const customer = (name: string, email: string) => ({
        name,
        contactName: 'Ana',
        email,
        phone: '555-0100',
      });
      await dataSource
        .getRepository(Customer)
        .save([
          customer('Wine Bar', 'b@example.com'),
          customer('Cellar Door', 'a@example.com'),
        ]);

      const res = await request(app.getHttpServer())
        .get('/customers')
        .expect(200);

      expect(res.body).toEqual([
        {
          id: expect.any(String),
          name: 'Cellar Door',
          contactName: 'Ana',
          email: 'a@example.com',
          phone: '555-0100',
        },
        {
          id: expect.any(String),
          name: 'Wine Bar',
          contactName: 'Ana',
          email: 'b@example.com',
          phone: '555-0100',
        },
      ]);
      expect(customerListSchema.safeParse(res.body).success).toBe(true);
    });
  });

  describe('GET /customers search and GET /customers/:id', () => {
    const UNKNOWN = '00000000-0000-4000-8000-000000000999';
    const server = () => request(app.getHttpServer());
    const names = (body: { name: string }[]) => body.map((c) => c.name);

    beforeEach(async () => {
      const customer = (name: string, contactName: string) => ({
        name,
        contactName,
        email: `${name}@example.com`,
        phone: '555-0100',
      });
      await dataSource
        .getRepository(Customer)
        .save([
          customer('Café Rosé', 'Ana'),
          customer('Bodega 100%', 'José Núñez'),
          customer('Bodega 1000', 'Rita'),
          customer('Cellar Door', 'Rosa'),
        ]);
    });

    it('matches name and contact name ignoring case and accents', async () => {
      const byName = await server().get('/customers?q=CAFE').expect(200);
      expect(names(byName.body)).toEqual(['Café Rosé']);
      const byContact = await server().get('/customers?q=nunez').expect(200);
      expect(names(byContact.body)).toEqual(['Bodega 100%']);
      const typedAccent = await server().get('/customers?q=ROSÉ').expect(200);
      expect(names(typedAccent.body)).toEqual(['Café Rosé']);
    });

    it('treats % and _ in q literally', async () => {
      const res = await server().get('/customers?q=100%25').expect(200);
      expect(names(res.body)).toEqual(['Bodega 100%']);
      await server().get('/customers?q=%25%25%25').expect(200).expect([]);
    });

    it('returns an empty array when nothing matches', async () => {
      await server().get('/customers?q=zzz').expect(200).expect([]);
    });

    it('limits the list ordered by name', async () => {
      const res = await server().get('/customers?limit=2').expect(200);
      expect(names(res.body)).toEqual(['Bodega 100%', 'Bodega 1000']);
    });

    it.each(['q=ab', 'q=%20%20a%20', 'limit=0', 'limit=51', 'limit=abc'])(
      'returns 400 for %s',
      async (query) => {
        const res = await server().get(`/customers?${query}`).expect(400);
        expect(res.body.reason).toBe('invalid_request');
      },
    );

    it('returns one customer by id', async () => {
      const [{ id }] = await dataSource
        .getRepository(Customer)
        .findBy({ name: 'Cellar Door' });
      const res = await server().get(`/customers/${id}`).expect(200);
      expect(res.body).toEqual({
        id,
        name: 'Cellar Door',
        contactName: 'Rosa',
        email: 'Cellar Door@example.com',
        phone: '555-0100',
      });
    });

    it('returns 404 for an unknown id and 400 for an invalid one', async () => {
      await server().get(`/customers/${UNKNOWN}`).expect(404);
      await server().get('/customers/not-a-uuid').expect(400);
    });
  });
});
