import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const applicationIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid application identifier.'),
});

export const jobApplicantsParamSchema = z.object({
  jobId: z.string().trim().regex(objectIdRegex, 'Invalid job identifier.'),
});

export const createApplicationSchema = z.object({
  jobId: z.string().trim().regex(objectIdRegex, 'Valid jobId is required.'),
  resumeId: z.string().trim().regex(objectIdRegex, 'Valid resumeId is required.'),
});

export const listMyApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z
    .enum(['applied', 'shortlisted', 'assessment', 'interview', 'offered', 'rejected', 'withdrawn'])
    .optional(),
  q: z.string().trim().max(100).optional(),
});

export const updateApplicationNotesSchema = z.object({
  notes: z.string().trim().max(2000),
});

export const listJobApplicantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z
    .enum(['applied', 'shortlisted', 'assessment', 'interview', 'offered', 'rejected', 'withdrawn'])
    .optional(),
  branch: z.string().trim().toUpperCase().optional(),
  minCgpa: z.coerce.number().min(0).max(10).optional(),
  q: z.string().trim().max(100).optional(),
});

export const bulkStatusUpdateSchema = z.object({
  applicationIds: z
    .array(z.string().trim().regex(objectIdRegex, 'Invalid application identifier.'))
    .min(1, 'At least one applicationId is required.')
    .max(200),
  status: z.enum(['shortlisted', 'assessment', 'interview', 'offered', 'rejected']),
  currentRound: z.string().trim().min(1).max(120).optional(),
  note: z.string().trim().max(400).optional().default(''),
});

export const singleStatusUpdateSchema = z.object({
  status: z.enum(['shortlisted', 'assessment', 'interview', 'offered', 'rejected']),
  currentRound: z.string().trim().min(1).max(120).optional(),
  note: z.string().trim().max(400).optional().default(''),
});
