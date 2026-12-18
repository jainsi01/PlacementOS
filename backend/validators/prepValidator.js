import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const PREP_CATEGORIES = ['quant', 'logical', 'verbal', 'os', 'dbms', 'cn', 'oops'];
export const PREP_GROUPS = ['core_cs', 'aptitude'];

export const moduleIdParamSchema = z.object({
  moduleId: z.string().trim().regex(objectIdRegex, 'Invalid preparation module identifier.'),
});

export const quizIdParamSchema = z.object({
  quizId: z.string().trim().regex(objectIdRegex, 'Invalid quiz identifier.'),
});

export const listPrepModulesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  category: z.enum(PREP_CATEGORIES).optional(),
  group: z.enum(PREP_GROUPS).optional(),
  q: z.string().trim().max(100).optional(),
});

export const updatePrepProgressSchema = z.object({
  completedSubtopics: z
    .array(z.string().trim().min(1, 'Subtopic cannot be empty.').max(160))
    .max(100),
  confidenceLevel: z.coerce.number().int().min(1).max(5).optional(),
});

export const listQuizzesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  category: z.enum(PREP_CATEGORIES).optional(),
  group: z.enum(PREP_GROUPS).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
});

export const submitQuizAttemptSchema = z.object({
  answers: z
    .array(
      z.object({
        questionIndex: z.coerce.number().int().min(0),
        selectedIndex: z.coerce.number().int().min(0),
      })
    )
    .min(1, 'Submit at least one answer.')
    .max(100),
  timeTakenSec: z.coerce.number().int().min(0).max(14400).optional().default(0),
});
