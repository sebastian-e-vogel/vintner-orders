import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { salesRepListSchema } from '@vintner/contracts';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { SalesRep } from '../src/database/entities/index.js';
import { createUserWithSession } from './auth-fixtures.js';

describe('GET /sales-reps (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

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
    await dataSource.query('TRUNCATE sales_rep CASCADE');
  });

  const get = (cookie?: string) => {
    const req = request(app.getHttpServer()).get('/sales-reps');
    return cookie ? req.set('Cookie', cookie) : req;
  };

  it('lists id and name ordered by name for an admin', async () => {
    const reps = await dataSource.getRepository(SalesRep).save([
      { name: 'Zoe', email: 'z@example.com' },
      { name: 'Ana', email: 'a@example.com' },
    ]);
    const { cookie } = await createUserWithSession(app, { role: 'admin' });

    const res = await get(cookie).expect(200);

    expect(res.body).toEqual([
      { id: reps[1].id, name: 'Ana' },
      { id: reps[0].id, name: 'Zoe' },
    ]);
    expect(salesRepListSchema.safeParse(res.body).success).toBe(true);
  });

  it('returns an empty list when there are no reps', async () => {
    const { cookie } = await createUserWithSession(app, { role: 'admin' });
    await get(cookie).expect(200).expect([]);
  });

  it('returns 403 for a sales rep', async () => {
    const { cookie } = await createUserWithSession(app);
    await get(cookie).expect(403);
  });

  it('returns 401 without a session', async () => {
    await get().expect(401);
  });
});
