import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.user?.id ? `ai:user:${req.user.id}` : `ai:ip:${ipKeyGenerator(req.ip || '127.0.0.1')}`,
  message: {
    success: false,
    error: {
      code: 'AI_RATE_LIMITED',
      message: 'Too many AI requests in a short window. Please wait a minute before retrying.',
    },
  },
});
