import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import {
  customerListSchema,
  producerListSchema,
  winePageSchema,
  type WinePage,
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
    const get = (query = '') =>
      request(app.getHttpServer()).get(`/wines${query}`);
    const skus = (body: { items: { sku: string }[] }) =>
      body.items.map((w) => w.sku);

    it('returns an empty page when there are no wines', async () => {
      await get().expect(200).expect({ items: [], nextCursor: null });
    });

    it('returns exactly the contract shape', async () => {
      await dataSource.getRepository(Wine).save(wine({ vintage: null }));

      const res = await get().expect(200);

      expect(res.body).toEqual({
        items: [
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
        ],
        nextCursor: null,
      });
      expect(winePageSchema.safeParse(res.body).success).toBe(true);
    });

    // Ties on producer and name, and several non-vintage wines.
    const seedOrdered = async () => {
      await dataSource.getRepository(Wine).save([
        wine({
          sku: 'a1',
          producer: 'Aubert',
          name: 'Chardonnay',
          vintage: 2020,
        }),
        wine({
          sku: 'a2',
          producer: 'Aubert',
          name: 'Chardonnay',
          vintage: 2018,
        }),
        wine({
          sku: 'a3',
          producer: 'Aubert',
          name: 'Chardonnay',
          vintage: null,
        }),
        wine({
          sku: 'a4',
          producer: 'Aubert',
          name: 'Chardonnay',
          vintage: null,
        }),
        wine({
          sku: 'a5',
          producer: 'Aubert',
          name: 'Chardonnay',
          vintage: 2018,
        }),
        wine({ sku: 'a6', producer: 'Aubert', name: 'Pinot', vintage: null }),
        wine({
          sku: 'b1',
          producer: 'Bollinger',
          name: 'Brut',
          vintage: null,
        }),
        wine({
          sku: 'b2',
          producer: 'Bollinger',
          name: 'Brut',
          vintage: 2012,
        }),
      ]);
      const rows = await dataSource
        .getRepository(Wine)
        .createQueryBuilder('wine')
        .orderBy('wine.producer', 'ASC')
        .addOrderBy('wine.name', 'ASC')
        .addOrderBy('wine.vintage', 'ASC', 'NULLS LAST')
        .addOrderBy('wine.id', 'ASC')
        .getMany();
      return rows.map((w) => w.sku);
    };

    it('orders by producer, name, vintage (non-vintage last), then id', async () => {
      const expected = await seedOrdered();
      const res = await get().expect(200);
      expect(skus(res.body)).toEqual(expected);
      expect(skus(res.body).slice(0, 2).sort()).toEqual(['a2', 'a5']);
      expect(skus(res.body).slice(2)[0]).toBe('a1');
      expect(skus(res.body).slice(3, 5).sort()).toEqual(['a3', 'a4']);
    });

    it.each([1, 2, 3, 8])(
      'walks every page once with limit=%i, across ties and null vintages',
      async (limit) => {
        const expected = await seedOrdered();
        const walked: string[] = [];
        let cursor: string | null = null;
        for (let pages = 0; pages < 10; pages++) {
          const res: { body: WinePage } = await get(
            `?limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`,
          ).expect(200);
          walked.push(...skus(res.body));
          cursor = res.body.nextCursor;
          if (!cursor) break;
        }
        expect(walked).toEqual(expected);
      },
    );

    it('returns nextCursor null when the page is exactly full and last', async () => {
      await dataSource
        .getRepository(Wine)
        .save([wine({ sku: 'a' }), wine({ sku: 'b' })]);
      const res = await get('?limit=2').expect(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.nextCursor).toBeNull();
    });

    it('matches q on name regardless of case and accents', async () => {
      await dataSource
        .getRepository(Wine)
        .save([
          wine({ sku: 'a', name: 'Rosé de Provence' }),
          wine({ sku: 'b' }),
        ]);
      expect(skus((await get('?q=rose').expect(200)).body)).toEqual(['a']);
      expect(skus((await get('?q=ROSÉ%20DE').expect(200)).body)).toEqual(['a']);
    });

    it('matches q on a sku fragment, ignoring case', async () => {
      await dataSource
        .getRepository(Wine)
        .save([wine({ sku: 'AUB-PN-21' }), wine({ sku: 'XYZ-1' })]);
      expect(skus((await get('?q=pn-21').expect(200)).body)).toEqual([
        'AUB-PN-21',
      ]);
    });

    it('does not match q on producer or region', async () => {
      await dataSource.getRepository(Wine).save(
        wine({
          producer: 'Zanzibar Estate',
          region: 'Quuxland',
          name: 'Plain',
        }),
      );
      await get('?q=zanzibar')
        .expect(200)
        .expect({ items: [], nextCursor: null });
      await get('?q=quuxland')
        .expect(200)
        .expect({ items: [], nextCursor: null });
    });

    it('treats % and _ in q literally', async () => {
      await dataSource
        .getRepository(Wine)
        .save([
          wine({ sku: 'a', name: 'Brut 100%' }),
          wine({ sku: 'b', name: 'Brut 1000' }),
        ]);
      expect(skus((await get('?q=100%25').expect(200)).body)).toEqual(['a']);
      await get('?q=t_1').expect(200).expect({ items: [], nextCursor: null });
    });

    it('filters producer and sku exactly and combines them with q (AND)', async () => {
      await dataSource
        .getRepository(Wine)
        .save([
          wine({ sku: 'a', producer: 'Aubert', name: 'Chardonnay' }),
          wine({ sku: 'b', producer: 'Aubert', name: 'Pinot' }),
          wine({ sku: 'c', producer: 'Bollinger', name: 'Chardonnay' }),
        ]);
      expect(skus((await get('?producer=Aubert').expect(200)).body)).toEqual([
        'a',
        'b',
      ]);
      expect(skus((await get('?producer=aubert').expect(200)).body)).toEqual(
        [],
      );
      expect(skus((await get('?sku=c').expect(200)).body)).toEqual(['c']);
      expect(skus((await get('?sku=zz').expect(200)).body)).toEqual([]);
      expect(
        skus((await get('?producer=Aubert&q=chard').expect(200)).body),
      ).toEqual(['a']);
      await get('?producer=Aubert&sku=c')
        .expect(200)
        .expect({ items: [], nextCursor: null });
    });

    it('pages within a filtered search', async () => {
      await dataSource
        .getRepository(Wine)
        .save([
          wine({ sku: 'a', name: 'Rosé 1', vintage: 2020 }),
          wine({ sku: 'b', name: 'Rosé 1', vintage: null }),
          wine({ sku: 'c', name: 'Rosé 2' }),
          wine({ sku: 'd', name: 'Other' }),
        ]);
      const first = await get('?q=rose&limit=2').expect(200);
      expect(skus(first.body)).toEqual(['a', 'b']);
      const second = await get(
        `?q=rose&limit=2&cursor=${first.body.nextCursor}`,
      ).expect(200);
      expect(skus(second.body)).toEqual(['c']);
      expect(second.body.nextCursor).toBeNull();
    });

    it.each([
      'q=ro',
      'q=',
      'q=%20%20ro%20',
      'q=abc&q=def',
      'producer=',
      'sku=',
      'limit=0',
      'limit=101',
      'limit=abc',
      'limit=1.5',
      'cursor=not-a-uuid',
    ])('rejects %s with 400', async (query) => {
      const res = await get(`?${query}`).expect(400);
      expect(res.body.reason).toBe('invalid_request');
    });

    it('rejects an unknown cursor with 400', async () => {
      const res = await get(`?cursor=${randomUUID()}`).expect(400);
      expect(res.body).toEqual({
        reason: 'invalid_request',
        fieldErrors: { cursor: 'Unknown cursor' },
      });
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
