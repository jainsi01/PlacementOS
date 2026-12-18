import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

const optionalUrlSchema = z
  .string()
  .trim()
  .max(400)
  .refine(
    (val) => val === '' || /^https?:\/\/.+/i.test(val),
    'External URL must start with http:// or https://'
  );

export const problemIdParamSchema = z.object({
  problemId: z.string().trim().regex(objectIdRegex, 'Invalid DSA problem identifier.'),
});

export const listDsaProblemsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  topic: z.string().trim().max(60).optional(),
  company: z.string().trim().max(60).optional(),
  status: z.enum(['todo', 'attempted', 'solved', 'revise']).optional(),
  q: z.string().trim().max(100).optional(),
});

export const createCustomProblemSchema = z.object({
  title: z.string().trim().min(2, 'Problem title is required.').max(160),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  topics: z.array(z.string().trim().min(1).max(60)).min(1, 'Provide at least one topic.').max(10),
  companyTags: z.array(z.string().trim().min(1).max(60)).max(15).optional().default([]),
  externalUrl: optionalUrlSchema.optional().default(''),
  timeComplexity: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(2000).optional().default(''),
});

export const upsertDsaProgressSchema = z.object({
  status: z.enum(['todo', 'attempted', 'solved', 'revise']),
  notes: z.string().trim().max(2000).optional(),
  timeComplexity: z.string().trim().max(60).optional(),
  spaceComplexity: z.string().trim().max(60).optional(),
});
