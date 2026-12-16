import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { PostgreSqlContainer } from '@testcontainers/postgresql';

// The API webServer for the e2e: a throwaway Postgres, then build, migrate, seed and the API.
// Playwright starts webServer before globalSetup, so the container has to start here.
// Run from the repo root; the API port comes in as PORT.

let child: ChildProcess | undefined;
let stopping = false;

function stop() {
  // A second signal while the container is still starting gives up; the Testcontainers reaper removes it.
  if (stopping) process.exit(1);
  stopping = true;
  child?.kill('SIGTERM');
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

function run(command: string, args: string[], env: NodeJS.ProcessEnv) {
  return new Promise<void>((resolve, reject) => {
    if (stopping) return reject(new Error('Stopped'));
    child = spawn(command, args, { env, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 && !stopping
        ? resolve()
        : reject(new Error(`${command} ${args.join(' ')} exited with ${code}`)),
    );
  });
}

// Fail before the slow steps, and for a listener that does not speak HTTP too.
await new Promise<void>((resolve, reject) => {
  const probe = createServer();
  probe.once('error', () =>
    reject(
      new Error(
        `Port ${process.env.PORT} is already in use. Stop what uses it, or set E2E_PORT_BASE to another port.`,
      ),
    ),
  );
  probe.listen(Number(process.env.PORT), () => probe.close(() => resolve()));
}).catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});

const container = await new PostgreSqlContainer('postgres:18').start();
try {
  // Real environment variables win over the root .env, so the dev database is never read.
  const env = {
    ...process.env,
    POSTGRES_HOST: container.getHost(),
    POSTGRES_PORT: String(container.getPort()),
    POSTGRES_USER: container.getUsername(),
    POSTGRES_PASSWORD: container.getPassword(),
    POSTGRES_DB: container.getDatabase(),
  };
  const api = ['--filter', '@vintner/api'];
  await run('pnpm', [...api, 'build'], env);
  await run(
    'pnpm',
    [
      ...api,
      'exec',
      'typeorm',
      'migration:run',
      '-d',
      'dist/database/data-source.js',
    ],
    env,
  );
  await run(
    'pnpm',
    [...api, 'exec', 'node', 'dist/database/seed/run-seed.js'],
    env,
  );
  await run('pnpm', [...api, 'start:prod'], env);
} catch (error) {
  if (!stopping) console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await container.stop();
}
