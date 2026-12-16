import { z } from 'zod';

export const salesRepSchema = z.object({ id: z.uuid(), name: z.string() });
export type SalesRep = z.infer<typeof salesRepSchema>;

export const salesRepListSchema = z.array(salesRepSchema);
