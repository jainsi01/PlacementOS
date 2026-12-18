import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  analyzeResumeHandler,
  deleteResumeHandler,
  downloadResumeHandler,
  getAiUsageHandler,
  listMyResumesHandler,
  matchJobWithResumeHandler,
  setDefaultResumeHandler,
  uploadResumeHandler,
} from '../controllers/aiController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiters.js';
import { uploadResumeMiddleware } from '../middleware/uploadResume.js';
import { validateRequest } from '../middleware/validate.js';
import {
  analyzeResumeQuerySchema,
  jobMatchBodySchema,
  jobMatchParamSchema,
  listResumesQuerySchema,
  resumeIdParamSchema,
} from '../validators/aiValidator.js';

export const resumeRouter = Router();

resumeRouter.get(
  '/:resumeId/download',
  authenticate,
  authorize('student', 'admin'),
  validateRequest({ params: resumeIdParamSchema }),
  downloadResumeHandler
);

resumeRouter.use(authenticate, authorize('student'), requirePermission(PERMISSIONS.RESUMES_MANAGE_OWN));

resumeRouter.get('/', validateRequest({ query: listResumesQuerySchema }), listMyResumesHandler);
resumeRouter.post('/', uploadResumeMiddleware, uploadResumeHandler);
resumeRouter.patch(
  '/:resumeId/default',
  validateRequest({ params: resumeIdParamSchema }),
  setDefaultResumeHandler
);
resumeRouter.delete(
  '/:resumeId',
  validateRequest({ params: resumeIdParamSchema }),
  deleteResumeHandler
);
resumeRouter.post(
  '/:resumeId/analyze',
  aiRateLimiter,
  validateRequest({ params: resumeIdParamSchema, query: analyzeResumeQuerySchema }),
  analyzeResumeHandler
);

export const jobMatchRouter = Router();
jobMatchRouter.post(
  '/:id/match',
  authenticate,
  authorize('student'),
  requirePermission(PERMISSIONS.RESUMES_MANAGE_OWN),
  aiRateLimiter,
  validateRequest({ params: jobMatchParamSchema, body: jobMatchBodySchema }),
  matchJobWithResumeHandler
);

export const aiUsageRouter = Router();
aiUsageRouter.get('/usage', authenticate, authorize('student'), getAiUsageHandler);
