import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const interviewIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid interview identifier.'),
});

export const listMyInterviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'rescheduled']).optional(),
  timeframe: z.enum(['all', 'upcoming', 'past']).optional().default('all'),
});

export const updateInterviewNotesSchema = z.object({
  prepNotes: z.string().trim().max(2000),
});

export const listAdminInterviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  jobId: z.string().trim().regex(objectIdRegex, 'Invalid jobId.').optional(),
  studentId: z.string().trim().regex(objectIdRegex, 'Invalid studentId.').optional(),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'rescheduled']).optional(),
});

export const createInterviewSchema = z.object({
  applicationId: z.string().trim().regex(objectIdRegex, 'Valid applicationId is required.'),
  roundName: z.string().trim().min(2, 'Round name is required.').max(120),
  scheduledAt: z.coerce.date(),
  durationMinutes: z.coerce.number().int().min(10).max(300).optional().default(45),
  mode: z.enum(['online', 'offline']),
  locationOrLink: z.string().trim().min(2, 'Location or meeting link is required.').max(400),
});

export const updateInterviewSchema = z
  .object({
    roundName: z.string().trim().min(2).max(120).optional(),
    scheduledAt: z.coerce.date().optional(),
    durationMinutes: z.coerce.number().int().min(10).max(300).optional(),
    mode: z.enum(['online', 'offline']).optional(),
    locationOrLink: z.string().trim().min(2).max(400).optional(),
    status: z.enum(['scheduled', 'completed', 'cancelled', 'rescheduled']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one interview field must be provided.',
  });
