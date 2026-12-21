import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEV_ACCESS_DEFAULT = 'dev_access_secret_change_in_production';
const DEV_REFRESH_DEFAULT = 'dev_refresh_secret_change_in_production';

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(5000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required in backend/.env'),
    MONGODB_DB_NAME: z.string().min(1).default('placementos'),
    CLIENT_URL: z.string().default('http://localhost:5173'),
    JWT_ACCESS_SECRET: z.string().min(8).default(DEV_ACCESS_DEFAULT),
    JWT_REFRESH_SECRET: z.string().min(8).default(DEV_REFRESH_DEFAULT),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
    GEMINI_API_KEY: z.string().optional().default(''),
    GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
    ALLOWED_EMAIL_DOMAINS: z.string().optional().default(''),
    MAX_RESUME_SIZE_MB: z.coerce.number().positive().default(5),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (data.JWT_ACCESS_SECRET === DEV_ACCESS_DEFAULT || data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'Production JWT_ACCESS_SECRET must be non-default and at least 32 characters.',
        });
      }
      if (data.JWT_REFRESH_SECRET === DEV_REFRESH_DEFAULT || data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'Production JWT_REFRESH_SECRET must be non-default and at least 32 characters.',
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const missingKeys = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
  console.error(`[Config] Invalid or missing environment variables: ${missingKeys}`);
  process.exit(1);
}

export const env = parsed.data;
