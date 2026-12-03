// Next URL with some search params changed and the others kept. null removes one.
export function urlWith(
  current: { toString(): string },
  changes: Record<string, string | null>,
) {
  const params = new URLSearchParams(current.toString());
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  const query = params.toString();
  return query ? `/?${query}` : '/';
}
