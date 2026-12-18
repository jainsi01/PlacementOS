import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getQuizForAttemptHandler,
  listPrepModulesHandler,
  listQuizzesHandler,
  submitQuizAttemptHandler,
  updatePrepModuleProgressHandler,
} from '../controllers/prepController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  listPrepModulesQuerySchema,
  listQuizzesQuerySchema,
  moduleIdParamSchema,
  quizIdParamSchema,
  submitQuizAttemptSchema,
  updatePrepProgressSchema,
} from '../validators/prepValidator.js';

const router = Router();

router.use(authenticate, authorize('student'), requirePermission(PERMISSIONS.PREP_MANAGE_OWN));

router.get(
  '/modules',
  validateRequest({ query: listPrepModulesQuerySchema }),
  listPrepModulesHandler
);

router.put(
  '/modules/:moduleId/progress',
  validateRequest({ params: moduleIdParamSchema, body: updatePrepProgressSchema }),
  updatePrepModuleProgressHandler
);

router.get(
  '/quizzes',
  validateRequest({ query: listQuizzesQuerySchema }),
  listQuizzesHandler
);

router.get(
  '/quizzes/:quizId',
  validateRequest({ params: quizIdParamSchema }),
  getQuizForAttemptHandler
);

router.post(
  '/quizzes/:quizId/attempt',
  validateRequest({ params: quizIdParamSchema, body: submitQuizAttemptSchema }),
  submitQuizAttemptHandler
);

export default router;
