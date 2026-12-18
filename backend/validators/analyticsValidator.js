import { z } from 'zod';

export const studentProgressQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(365).default(90),
});

export const adminOverviewQuerySchema = z.object({
  batchYear: z.coerce.number().int().min(2020).max(2040).optional(),
  branch: z.string().trim().toUpperCase().min(1).max(24).optional(),
  months: z.coerce.number().int().min(1).max(24).default(6),
});
