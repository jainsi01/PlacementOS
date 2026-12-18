import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  completeMockInterviewHandler,
  getMockInterviewHandler,
  listMyMockInterviewsHandler,
  startMockInterviewHandler,
  submitMockAnswerHandler,
} from '../controllers/aiController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiters.js';
import { validateRequest } from '../middleware/validate.js';
import {
  listMockInterviewsQuerySchema,
  sessionIdParamSchema,
  startMockInterviewSchema,
  submitMockAnswerSchema,
} from '../validators/aiValidator.js';

const router = Router();

router.use(authenticate, authorize('student'), requirePermission(PERMISSIONS.MOCK_INTERVIEW_OWN));

router.post('/', aiRateLimiter, validateRequest({ body: startMockInterviewSchema }), startMockInterviewHandler);
router.get('/', validateRequest({ query: listMockInterviewsQuerySchema }), listMyMockInterviewsHandler);
router.get(
  '/:sessionId',
  validateRequest({ params: sessionIdParamSchema }),
  getMockInterviewHandler
);
router.post(
  '/:sessionId/message',
  aiRateLimiter,
  validateRequest({ params: sessionIdParamSchema, body: submitMockAnswerSchema }),
  submitMockAnswerHandler
);
router.post(
  '/:sessionId/complete',
  aiRateLimiter,
  validateRequest({ params: sessionIdParamSchema }),
  completeMockInterviewHandler
);

export default router;
