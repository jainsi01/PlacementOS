import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const NOTIFICATION_TYPES = [
  'announcement',
  'application_update',
  'interview_scheduled',
  'profile_verified',
  'system',
];

export const notificationIdParamSchema = z.object({
  notificationId: z.string().trim().regex(objectIdRegex, 'Invalid notification identifier.'),
});

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(NOTIFICATION_TYPES).optional(),
  isRead: z.enum(['true', 'false']).optional(),
});
