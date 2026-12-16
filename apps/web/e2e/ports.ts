import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

// Each worktree gets its own pair of ports (4000-4999, never the dev 3000/3001). They come from
// the worktree path, so the config and every Playwright worker compute the same values.
// E2E_PORT_BASE overrides the web port if two worktrees ever land on the same pair.
function portBase() {
  const override = process.env.E2E_PORT_BASE;
  if (override === undefined) {
    const worktree = resolve(__dirname, '../../..');
    const hash = createHash('sha256').update(worktree).digest().readUInt32BE(0);
    return 4000 + 2 * (hash % 500);
  }
  const base = Number(override);
  if (!Number.isInteger(base) || base < 1024 || base > 65534) {
    throw new Error(
      `E2E_PORT_BASE must be an integer from 1024 to 65534 (the API uses the next port), got "${override}".`,
    );
  }
  return base;
}

export const WEB_PORT = portBase();
export const API_PORT = WEB_PORT + 1;
export const API_URL = `http://localhost:${API_PORT}`;
