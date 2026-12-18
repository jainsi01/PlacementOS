import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const studentIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid student identifier.'),
});

const optionalUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (val) => val === '' || /^https?:\/\/.+/i.test(val),
    'Links must start with http:// or https://'
  );

export const updateStudentProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(24).optional(),
    bio: z.string().trim().max(1000).optional(),
    skills: z.array(z.string().trim().min(1).max(48)).max(40).optional(),
    links: z
      .object({
        github: optionalUrlSchema.optional(),
        linkedin: optionalUrlSchema.optional(),
        portfolio: optionalUrlSchema.optional(),
      })
      .optional(),
    rollNumber: z.string().trim().min(2).max(40).toUpperCase().optional(),
    branch: z.string().trim().min(2).max(24).toUpperCase().optional(),
    batchYear: z.coerce.number().int().min(2020).max(2040).optional(),
    cgpa: z.coerce.number().min(0).max(10).optional(),
    activeBacklogs: z.coerce.number().int().min(0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided.',
  });

export const adminListStudentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  branch: z.string().trim().toUpperCase().optional(),
  batchYear: z.coerce.number().int().min(2020).max(2040).optional(),
  verificationStatus: z.enum(['pending', 'verified', 'rejected']).optional(),
  placementStatus: z.enum(['unplaced', 'placed', 'opted_out']).optional(),
  minCgpa: z.coerce.number().min(0).max(10).optional(),
  q: z.string().trim().max(100).optional(),
});

export const adminVerifyStudentSchema = z.object({
  status: z.enum(['verified', 'rejected', 'pending']),
  notes: z.string().trim().max(500).optional().default(''),
});

export const adminAcademicOverrideSchema = z
  .object({
    rollNumber: z.string().trim().min(2).max(40).toUpperCase().optional(),
    branch: z.string().trim().min(2).max(24).toUpperCase().optional(),
    batchYear: z.coerce.number().int().min(2020).max(2040).optional(),
    cgpa: z.coerce.number().min(0).max(10).optional(),
    activeBacklogs: z.coerce.number().int().min(0).optional(),
    placementStatus: z.enum(['unplaced', 'placed', 'opted_out']).optional(),
    highestOfferTier: z.enum(['none', 'standard', 'dream', 'super_dream']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one academic or placement field to update.',
  });

export const adminStudentStatusSchema = z.object({
  isActive: z.boolean(),
});
