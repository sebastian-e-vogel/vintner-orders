import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import {
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
} from '@nestjs/core';
import { Test } from '@nestjs/testing';
import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupDocs } from '../src/docs/setup-docs.js';

type Operation = {
  parameters?: { name: string; in: string }[];
  requestBody?: unknown;
  responses: Record<string, { content?: Record<string, unknown> }>;
  security?: unknown[];
};
type Spec = {
  openapi: string;
  components?: { securitySchemes?: Record<string, unknown> };
  paths: Record<string, Record<string, Operation>>;
};

const joinPath = (...parts: string[]) =>
  '/' +
  parts
    .map((part) => part.replace(/^\/|\/$/g, ''))
    .filter(Boolean)
    .join('/');

describe('API docs (e2e)', () => {
  let app: INestApplication<App>;
  let spec: Spec;
  let operations: [string, Operation][];

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupDocs(app);
    await app.init();
    spec = (await request(app.getHttpServer()).get('/docs/openapi.json')).body;
    operations = Object.entries(spec.paths).flatMap(([path, ops]) =>
      Object.entries(ops).map(([method, op]): [string, Operation] => [
        `${method} ${path}`,
        op,
      ]),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves Swagger UI at /docs', async () => {
    const res = await request(app.getHttpServer()).get('/docs').redirects(1);
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('serves a valid OpenAPI 3 document', async () => {
    expect(spec.openapi).toMatch(/^3\./);
    await expect(
      SwaggerParser.validate(structuredClone(spec) as never),
    ).resolves.toBeDefined();
  });

  it('lists every registered route, and nothing else', () => {
    const scanner = app.get(MetadataScanner);
    const registered: string[] = [];
    for (const { metatype, instance } of app
      .get(DiscoveryService)
      .getControllers()) {
      if (!metatype || !instance) continue;
      const base = Reflect.getMetadata(PATH_METADATA, metatype) as string;
      for (const name of scanner.getAllMethodNames(
        Object.getPrototypeOf(instance),
      )) {
        const handler = instance[name];
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as
          RequestMethod | undefined;
        if (method === undefined) continue;
        const sub = Reflect.getMetadata(PATH_METADATA, handler) as string;
        const path = joinPath(base, sub).replace(/:(\w+)/g, '{$1}');
        registered.push(`${RequestMethod[method].toLowerCase()} ${path}`);
      }
    }
    expect(registered.length).toBeGreaterThan(0);
    expect(operations.map(([name]) => name).sort()).toEqual(registered.sort());
  });

  it('documents 403 on the admin-only inventory policy update', () => {
    const op = (m: string) =>
      spec.paths['/settings/inventory-policy'][m].responses;
    expect(op('put')['403']?.content).toBeDefined();
    expect(op('get')['403']).toBeUndefined();
  });

  it('documents 403 on GET /sales-reps and none on POST /order-requests', () => {
    expect(
      spec.paths['/sales-reps']['get'].responses['403']?.content,
    ).toBeDefined();
    expect(
      spec.paths['/order-requests']['post'].responses['403'],
    ).toBeUndefined();
  });

  // The only routes that work without a session; /docs is outside Nest's guard.
  const publicOperations = ['post /auth/sign-in', 'get /health'];

  it('documents the session cookie and a 401 on every operation except the public ones', () => {
    expect(spec.components?.securitySchemes?.['cookie']).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
    });
    const nonPublic = operations.filter(
      ([name]) => !publicOperations.includes(name),
    );
    expect(nonPublic.length).toBeGreaterThan(0);
    expect(
      nonPublic.filter(([, op]) => !op.security?.length).map(([n]) => n),
    ).toEqual([]);
    expect(
      nonPublic
        .filter(([, op]) => op.responses['401']?.content === undefined)
        .map(([n]) => n),
    ).toEqual([]);
    expect(
      operations
        .filter(([name]) => publicOperations.includes(name))
        .filter(([, op]) => op.security?.length)
        .map(([n]) => n),
    ).toEqual([]);
  });

  it('answers 401 on every non-public operation without a session', async () => {
    const uuid = '00000000-0000-4000-8000-000000000001';
    const statuses: Record<string, number> = {};
    for (const [name] of operations) {
      if (publicOperations.includes(name)) continue;
      const [method, path] = name.split(' ');
      const url = path.replace(/\{\w+\}/g, uuid);
      statuses[name] = (
        await request(app.getHttpServer())[method as 'get' | 'post' | 'put'](
          url,
        )
      ).status;
    }
    expect(Object.values(statuses).length).toBeGreaterThan(0);
    expect(
      Object.entries(statuses).filter(([, status]) => status !== 401),
    ).toEqual([]);
  });

  it('answers 401 for a cookie the API does not know', async () => {
    const res = await request(app.getHttpServer())
      .get('/wines')
      .set('Cookie', '__Host-sid=unknown-token');
    expect(res.status).toBe(401);
  });

  it('serves /health, /docs and the OpenAPI document without a session', async () => {
    const server = app.getHttpServer();
    expect((await request(server).get('/health')).status).toBe(200);
    expect((await request(server).get('/docs').redirects(1)).status).toBe(200);
    expect((await request(server).get('/docs/openapi.json')).status).toBe(200);
  });

  // A handler without @ApiResponse still appears in the spec, but with no schema.
  // A 204 has no body, so it is documented without one.
  it('gives every operation a 2xx response with a schema', () => {
    const missing = operations
      .filter(
        ([, op]) =>
          !Object.entries(op.responses).some(
            ([status, response]) =>
              status === '204' ||
              (status.startsWith('2') && response.content !== undefined),
          ),
      )
      .map(([name]) => name);
    expect(missing).toEqual([]);
  });

  it('documents the 400 on every operation that takes input', () => {
    const missing = operations
      .filter(
        ([, op]) =>
          (op.requestBody !== undefined || op.parameters?.length) &&
          op.responses['400']?.content === undefined,
      )
      .map(([name]) => name);
    expect(missing).toEqual([]);
  });

  it('documents the Idempotency-Key header of POST /order-requests', () => {
    const post = spec.paths['/order-requests']?.post;
    expect(post?.parameters).toContainEqual(
      expect.objectContaining({ name: 'Idempotency-Key', in: 'header' }),
    );
  });
});
