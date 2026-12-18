import { z } from 'zod';

export const overviewQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  includeIndexes: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
});

export const modelParamSchema = z.object({
  modelName: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z][A-Za-z0-9]*$/, 'Model name must be alphanumeric'),
});

export const syncIndexesBodySchema = z.object({
  modelName: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z][A-Za-z0-9]*$/, 'Model name must be alphanumeric')
    .optional(),
});

export const auditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().min(1).max(80).optional(),
  targetCollection: z.string().trim().min(1).max(80).optional(),
});
