export const minSearchLength = 3;

// The API answers 400 below 3 characters after trimming, so a shorter q is not sent.
export function validQuery(raw: string | undefined) {
  const trimmed = raw?.trim() ?? '';
  return trimmed.length >= minSearchLength ? trimmed : undefined;
}
