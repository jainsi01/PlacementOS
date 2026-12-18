import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
  registerHandler,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { changePasswordSchema, loginSchema, registerSchema } from '../validators/authValidator.js';
import { env } from '../config/env.js';

const router = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again later.',
    },
  },
});

router.post('/register', authRateLimiter, validateRequest({ body: registerSchema }), registerHandler);
router.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), loginHandler);
router.post('/refresh', refreshHandler);
router.post('/logout', logoutHandler);
router.get('/me', authenticate, meHandler);
router.post(
  '/change-password',
  authenticate,
  validateRequest({ body: changePasswordSchema }),
  changePasswordHandler
);

export default router;
