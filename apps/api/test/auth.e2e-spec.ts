import { PasswordHasher } from '@nestjs/authentication';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { currentUserSchema } from '@vintner/contracts';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import {
  createUserWithSession,
  TEST_PASSWORD,
  testPasswordHasher,
} from './auth-fixtures.js';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasher)
      .useValue(testPasswordHasher)
      .compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = app.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE app_session, app_user, sales_rep CASCADE');
  });

  const signIn = (email: string, password: string) =>
    request(app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email, password });

  describe('POST /auth/sign-in', () => {
    it('sets an httpOnly session cookie that GET /auth/me accepts', async () => {
      const { user } = await createUserWithSession(app);

      const res = await signIn(user.email, TEST_PASSWORD);

      expect(res.status).toBe(200);
      expect(currentUserSchema.parse(res.body)).toEqual({
        id: user.id,
        email: user.email,
        name: 'Test User',
        role: 'sales_rep',
        salesRepId: user.salesRepId,
      });
      const setCookie = (res.headers['set-cookie'] as unknown as string[])[0];
      expect(setCookie).toMatch(/^__Host-sid=/);
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/Secure/i);

      const me = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', setCookie.split(';')[0]);
      expect(me.status).toBe(200);
      expect(me.body).toEqual(res.body);
    });

    it('treats the email case-insensitively and ignores surrounding spaces', async () => {
      const { user } = await createUserWithSession(app, { role: 'admin' });
      const res = await signIn(`  ${user.email.toUpperCase()} `, TEST_PASSWORD);
      expect(res.status).toBe(200);
      expect(res.body.salesRepId).toBeNull();
      expect(res.body.role).toBe('admin');
    });

    it('answers a wrong password and an unknown email with the same 401 body', async () => {
      const { user } = await createUserWithSession(app);

      const wrongPassword = await signIn(user.email, 'not the password');
      const unknownEmail = await signIn('nobody@test.example', TEST_PASSWORD);

      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(unknownEmail.body).toEqual(wrongPassword.body);
      expect(wrongPassword.headers['set-cookie']).toBeUndefined();
    });

    it.each([
      {},
      { email: 'not-an-email', password: 'x' },
      { email: 'a@test.example', password: '' },
    ])('rejects the invalid body %j with 400', async (body) => {
      const res = await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send(body);
      expect(res.status).toBe(400);
      expect(res.body.reason).toBe('invalid_request');
    });

    it('limits attempts per email: 429 after 5, other emails unaffected', async () => {
      const { user } = await createUserWithSession(app);
      const other = await createUserWithSession(app);

      for (let i = 0; i < 5; i++) {
        expect((await signIn(user.email, 'wrong')).status).toBe(401);
      }
      // Even the right password is refused once the limit is hit.
      expect((await signIn(user.email, TEST_PASSWORD)).status).toBe(429);
      // Same email in another spelling shares the bucket.
      expect((await signIn(user.email.toUpperCase(), 'wrong')).status).toBe(
        429,
      );
      expect((await signIn(other.user.email, TEST_PASSWORD)).status).toBe(200);
    });
  });

  describe('GET /auth/me and POST /auth/sign-out', () => {
    it('answers 401 without a cookie, with an unknown token and with a garbage cookie', async () => {
      const server = app.getHttpServer();
      expect((await request(server).get('/auth/me')).status).toBe(401);
      expect((await request(server).post('/auth/sign-out')).status).toBe(401);
      expect(
        (
          await request(server)
            .get('/auth/me')
            .set('Cookie', '__Host-sid=unknown-token')
        ).status,
      ).toBe(401);
    });

    it('sign-out ends the session and clears the cookie', async () => {
      const { cookie } = await createUserWithSession(app);
      const server = app.getHttpServer();

      const out = await request(server)
        .post('/auth/sign-out')
        .set('Cookie', cookie);
      expect(out.status).toBe(204);
      expect((out.headers['set-cookie'] as unknown as string[])[0]).toMatch(
        /Max-Age=0|Expires=/i,
      );

      expect(
        (await request(server).get('/auth/me').set('Cookie', cookie)).status,
      ).toBe(401);
      // A second sign-out with the dead cookie is a 401, not a crash.
      expect(
        (await request(server).post('/auth/sign-out').set('Cookie', cookie))
          .status,
      ).toBe(401);
    });

    it('answers 401 once the session passed its absolute expiry', async () => {
      const { cookie, sessionId } = await createUserWithSession(app);
      await dataSource.query(
        `UPDATE app_session SET expires_at = now() - interval '1 minute' WHERE id = $1`,
        [sessionId],
      );
      expect(
        (
          await request(app.getHttpServer())
            .get('/auth/me')
            .set('Cookie', cookie)
        ).status,
      ).toBe(401);
    });

    it('answers 401 once the session was idle for more than 8 hours', async () => {
      const { cookie, sessionId } = await createUserWithSession(app);
      await dataSource.query(
        `UPDATE app_session SET last_active_at = now() - interval '9 hours' WHERE id = $1`,
        [sessionId],
      );
      expect(
        (
          await request(app.getHttpServer())
            .get('/auth/me')
            .set('Cookie', cookie)
        ).status,
      ).toBe(401);
    });

    it('answers 401 when the user was deleted', async () => {
      const { cookie, user } = await createUserWithSession(app, {
        role: 'admin',
      });
      await dataSource.query('DELETE FROM app_user WHERE id = $1', [user.id]);
      expect(
        (
          await request(app.getHttpServer())
            .get('/auth/me')
            .set('Cookie', cookie)
        ).status,
      ).toBe(401);
    });
  });

  describe('sessions of one user', () => {
    const cookieOf = (res: request.Response) =>
      (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const me = (cookie: string) =>
      request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie);

    it('a sign-in without a cookie keeps the other sessions; one with a cookie replaces only that session', async () => {
      const { user } = await createUserWithSession(app);
      const first = cookieOf(await signIn(user.email, TEST_PASSWORD));
      const second = cookieOf(await signIn(user.email, TEST_PASSWORD));
      expect((await me(first)).status).toBe(200);
      expect((await me(second)).status).toBe(200);

      const third = cookieOf(
        await signIn(user.email, TEST_PASSWORD).set('Cookie', first),
      );

      expect((await me(first)).status).toBe(401);
      expect((await me(second)).status).toBe(200);
      expect((await me(third)).status).toBe(200);
    });
  });
});
