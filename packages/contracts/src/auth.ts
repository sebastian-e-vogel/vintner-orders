import { z } from 'zod';

export const roleSchema = z.enum(['sales_rep', 'admin']);
export type Role = z.infer<typeof roleSchema>;

// Emails are compared lowercase and trimmed everywhere (sign-in, seeds, throttling).
export const normalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email());

export const signInBodySchema = z.object({
  email: normalizedEmailSchema,
  password: z.string().min(1).max(1024),
});
export type SignInBody = z.infer<typeof signInBodySchema>;

export const currentUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: roleSchema,
  salesRepId: z.uuid().nullable(),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

// Nest's default error body, used by the 401, 403 and 429 responses.
export const errorResponseSchema = z.object({
  statusCode: z.number().int(),
  message: z.string(),
  error: z.string().optional(),
});
