import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password is too long.')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
  .regex(/\d/, 'Password must contain at least one number.');

export const registerSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  password: strongPasswordSchema,
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  rollNumber: z.string().trim().min(2, 'Roll number is required.').max(40).toUpperCase(),
  branch: z.string().trim().min(2, 'Branch is required.').max(24).toUpperCase(),
  batchYear: z.coerce.number().int().min(2020).max(2040),
  cgpa: z.coerce.number().min(0, 'CGPA must be >= 0').max(10, 'CGPA must be <= 10'),
  activeBacklogs: z.coerce.number().int().min(0).default(0),
  phone: z.string().trim().max(24).optional().default(''),
  skills: z.array(z.string().trim().min(1).max(48)).max(30).optional().default([]),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  password: z.string().min(1, 'Password is required.'),
  roleHint: z.enum(['student', 'admin']).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: strongPasswordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must differ from your current password.',
    path: ['newPassword'],
  });
