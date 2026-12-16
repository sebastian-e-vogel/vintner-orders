<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Browser e2e (Playwright)

Specs live in `e2e/` and run with Chromium against the real API and a throwaway Postgres. Each run has its own database and its own ports, so a running dev setup (web on :3000, API on :3001, database `vintner_orders`) is never touched, and several worktrees can run the e2e at the same time.

Setup:

1. Docker running (Testcontainers starts the database, as in the API tests), and `SEED_USER_PASSWORD` set: the config reads it from the root `.env` (a git worktree needs its own copy) or from the environment.
2. Install the browser once: `pnpm --filter @vintner/web exec playwright install chromium`.

Then `pnpm test:e2e` (from the root it also runs the API's HTTP tests). A run starts a Postgres container (`e2e/api-server.ts`), builds the API, migrates and seeds it, and starts the API and the web app. Playwright starts `webServer` before `globalSetup`, which is why the container starts in that script. The container is removed when the run ends, fails or is interrupted (Ctrl-C), and Testcontainers removes it if the process is killed. Nothing is shared between runs, so a migration left by another branch cannot break yours.

Ports come from `e2e/ports.ts`, the one place the config, `e2e/api.ts` and the specs read: web on a port in 4000-4999 derived from the worktree path, and the API on the next one. If another worktree gets the same pair (about 1 in 500), or anything else uses them, the run fails with an "already used" or "already in use" message instead of reusing that server. Set `E2E_PORT_BASE=<port>` (1024-65534) to pick another pair.

Specs share one database and one global policy, so they run one at a time. Specs that save requests or change the policy restore it (strict) when they finish, even on failure.
