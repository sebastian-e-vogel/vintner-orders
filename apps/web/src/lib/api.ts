import 'server-only';

// Server-only (see ADR 0006): the only place that reads API_URL.
export async function apiRequest(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    throw new Error(
      'API_URL is not set. Copy apps/web/.env.example to apps/web/.env.local.',
    );
  }
  return fetch(`${apiUrl}${path}`, { ...init, cache: 'no-store' });
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`API request failed: ${status} ${path}`);
  }
}

export async function apiFetch<T>(
  path: string,
  schema: { parse: (data: unknown) => T },
  init?: RequestInit,
): Promise<T> {
  const response = await apiRequest(path, init);
  if (!response.ok) {
    throw new ApiError(response.status, path);
  }
  return schema.parse(await response.json());
}
