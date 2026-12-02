import { z } from 'zod';
import { inventoryPolicySchema } from './inventory-policy.js';
import { wineSchema } from './wine.js';

const savedRequestLineSchema = z.object({
  // `available` is today's stock; the line keeps the stock seen at save time.
  wine: wineSchema.omit({ available: true }),
  quantity: z.number().int().positive(),
  availableAtSave: z.number().int().nonnegative(),
  shortBy: z.number().int().nonnegative(),
});

export const savedRequestListItemSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  policy: inventoryPolicySchema,
  contactName: z.string(),
  phone: z.string(),
  notes: z.string(),
  salesRepName: z.string(),
  customer: z.object({ name: z.string(), contactName: z.string() }),
  lines: z.array(savedRequestLineSchema),
});
export type SavedRequestListItem = z.infer<typeof savedRequestListItemSchema>;

// The cursor is the id of the last request on the page.
export const savedRequestsQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type SavedRequestsQuery = z.infer<typeof savedRequestsQuerySchema>;

export const savedRequestPageSchema = z.object({
  items: z.array(savedRequestListItemSchema),
  nextCursor: z.uuid().nullable(),
});
export type SavedRequestPage = z.infer<typeof savedRequestPageSchema>;

export const savedRequestCountSchema = z.object({
  count: z.number().int().nonnegative(),
});
export type SavedRequestCount = z.infer<typeof savedRequestCountSchema>;
