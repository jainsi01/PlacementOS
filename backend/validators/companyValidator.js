import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

const optionalWebsiteSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (val) => val === '' || /^https?:\/\/.+/i.test(val),
    'Website must start with http:// or https://'
  );

const optionalEmailSchema = z
  .string()
  .trim()
  .max(160)
  .refine((val) => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), 'Invalid POC email address');

export const companyIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid company identifier.'),
});

export const listCompaniesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  tier: z.enum(['standard', 'dream', 'super_dream']).optional(),
  q: z.string().trim().max(100).optional(),
});

export const createCompanySchema = z.object({
  name: z.string().trim().min(2, 'Company name is required.').max(140),
  industry: z.string().trim().max(100).optional().default(''),
  website: optionalWebsiteSchema.optional().default(''),
  location: z.string().trim().max(140).optional().default(''),
  tier: z.enum(['standard', 'dream', 'super_dream']).optional().default('standard'),
  pocName: z.string().trim().max(120).optional().default(''),
  pocEmail: optionalEmailSchema.optional().default(''),
  description: z.string().trim().max(2000).optional().default(''),
});

export const updateCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(140).optional(),
    industry: z.string().trim().max(100).optional(),
    website: optionalWebsiteSchema.optional(),
    location: z.string().trim().max(140).optional(),
    tier: z.enum(['standard', 'dream', 'super_dream']).optional(),
    pocName: z.string().trim().max(120).optional(),
    pocEmail: optionalEmailSchema.optional(),
    description: z.string().trim().max(2000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one company field must be provided.',
  });
