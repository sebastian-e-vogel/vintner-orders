import { z } from 'zod';

export const wineSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  producer: z.string(),
  // Null for non-vintage wines.
  vintage: z.number().int().nullable(),
  region: z.string(),
  sizeMl: z.number().int().positive(),
  sku: z.string(),
  available: z.number().int().nonnegative(),
});
export type Wine = z.infer<typeof wineSchema>;

// `q` matches name and SKU. The cursor is the id of the last wine on the page.
export const winesQuerySchema = z.object({
  q: z.string().trim().min(3).optional(),
  producer: z.string().min(1).optional(),
  sku: z.string().min(1).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type WinesQuery = z.infer<typeof winesQuerySchema>;

export const winePageSchema = z.object({
  items: z.array(wineSchema),
  nextCursor: z.uuid().nullable(),
});
export type WinePage = z.infer<typeof winePageSchema>;

export const wineListSchema = z.array(wineSchema);

export const producerListSchema = z.array(z.string());
export type ProducerList = z.infer<typeof producerListSchema>;

// An admin names the sales rep whose recent wines to read; a sales rep sends none.
export const recentWinesQuerySchema = z.object({
  salesRepId: z.uuid().optional(),
});
export type RecentWinesQuery = z.infer<typeof recentWinesQuerySchema>;
