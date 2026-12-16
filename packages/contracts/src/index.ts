import { z } from 'zod';

// Placeholder that proves the package wiring; replaced by the real schemas.
export const pingSchema = z.object({ message: z.string().min(1) });
export type Ping = z.infer<typeof pingSchema>;

export * from './inventory-policy.js';
export * from './wine.js';
export * from './sales-rep.js';

export const customerSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  contactName: z.string(),
  email: z.string(),
  phone: z.string(),
});
export type Customer = z.infer<typeof customerSchema>;

export const customerListSchema = z.array(customerSchema);

// Without `q` the list is the first `limit` customers.
export const customersQuerySchema = z.object({
  q: z.string().trim().min(3).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type CustomersQuery = z.infer<typeof customersQuerySchema>;
export * from './order-request.js';
export * from './save-order-request.js';
export * from './saved-order-requests.js';
export * from './last-time.js';
export * from './health.js';
export * from './auth.js';
