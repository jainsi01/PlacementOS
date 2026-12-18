import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const rbacUserIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid user identifier.'),
});

export const listRbacUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: z.enum(['student', 'admin']).optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  q: z.string().trim().max(100).optional(),
});

export const updateUserRoleBodySchema = z.object({
  role: z.enum(['student', 'admin']),
});

export const updateUserStatusBodySchema = z.object({
  isActive: z.boolean(),
});
