import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const jobIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid job identifier.'),
});

const eligibilitySchema = z.object({
  allowedBranches: z.array(z.string().trim().min(1).max(24).toUpperCase()).min(1, 'Select at least one branch'),
  minCgpa: z.coerce.number().min(0).max(10).default(0),
  maxBacklogs: z.coerce.number().int().min(0).default(0),
  targetBatches: z.array(z.coerce.number().int().min(2020).max(2040)).min(1, 'Select at least one batch'),
  allowPlacedUpgrades: z.boolean().optional().default(true),
});

const roundItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  order: z.coerce.number().int().min(1),
});

export const listStudentJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  tier: z.enum(['standard', 'dream', 'super_dream']).optional(),
  roleType: z.enum(['full_time', 'internship', 'ppo']).optional(),
  eligibility: z.enum(['all', 'eligible', 'ineligible']).optional().default('all'),
  q: z.string().trim().max(100).optional(),
});

export const listAdminJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['draft', 'open', 'closed']).optional(),
  companyId: z.string().trim().regex(objectIdRegex, 'Invalid company identifier.').optional(),
  q: z.string().trim().max(100).optional(),
});

export const createJobSchema = z.object({
  companyId: z.string().trim().regex(objectIdRegex, 'Valid companyId is required.'),
  title: z.string().trim().min(2, 'Job title is required.').max(160),
  roleType: z.enum(['full_time', 'internship', 'ppo']),
  ctcDisplay: z.string().trim().min(1, 'CTC display is required.').max(60),
  ctcNumeric: z.coerce.number().min(0).optional().default(0),
  location: z.string().trim().min(1, 'Location is required.').max(140),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(5000),
  requiredSkills: z.array(z.string().trim().min(1).max(48)).max(40).optional().default([]),
  eligibility: eligibilitySchema,
  rounds: z.array(roundItemSchema).max(12).optional().default([]),
  deadlineAt: z.coerce.date(),
  status: z.enum(['draft', 'open', 'closed']).optional().default('open'),
});

export const updateJobSchema = z
  .object({
    companyId: z.string().trim().regex(objectIdRegex, 'Invalid companyId.').optional(),
    title: z.string().trim().min(2).max(160).optional(),
    roleType: z.enum(['full_time', 'internship', 'ppo']).optional(),
    ctcDisplay: z.string().trim().min(1).max(60).optional(),
    ctcNumeric: z.coerce.number().min(0).optional(),
    location: z.string().trim().min(1).max(140).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    requiredSkills: z.array(z.string().trim().min(1).max(48)).max(40).optional(),
    eligibility: eligibilitySchema.partial().optional(),
    rounds: z.array(roundItemSchema).max(12).optional(),
    deadlineAt: z.coerce.date().optional(),
    status: z.enum(['draft', 'open', 'closed']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one job field must be provided.',
  });

export const updateJobStatusSchema = z.object({
  status: z.enum(['draft', 'open', 'closed']),
});
