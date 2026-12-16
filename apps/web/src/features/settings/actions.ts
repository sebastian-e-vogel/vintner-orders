'use server';

import { updateInventoryPolicyRequestSchema } from '@vintner/contracts';
import { ApiError } from '@/lib/api';
import type { SaveResult } from './InventoryPolicyForm';
import { putInventoryPolicy } from './api';

// A Server Action is a public POST endpoint, so its input is validated here.
// A thrown error reaches the client without its status, so a 403 is returned as a value.
export async function saveInventoryPolicy(
  policy: unknown,
): Promise<SaveResult | 'forbidden'> {
  const request = updateInventoryPolicyRequestSchema.parse({ policy });
  try {
    return await putInventoryPolicy(request.policy);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return 'forbidden';
    throw error;
  }
}
