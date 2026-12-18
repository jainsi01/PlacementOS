import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createCustomDsaProblemHandler,
  deleteCustomDsaProblemHandler,
  listDsaProblemsHandler,
  upsertDsaProgressHandler,
} from '../controllers/dsaController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createCustomProblemSchema,
  listDsaProblemsQuerySchema,
  problemIdParamSchema,
  upsertDsaProgressSchema,
} from '../validators/dsaValidator.js';

const router = Router();

router.use(authenticate, authorize('student'), requirePermission(PERMISSIONS.PREP_MANAGE_OWN));

router.get('/', validateRequest({ query: listDsaProblemsQuerySchema }), listDsaProblemsHandler);
router.post('/', validateRequest({ body: createCustomProblemSchema }), createCustomDsaProblemHandler);
router.put(
  '/:problemId/progress',
  validateRequest({ params: problemIdParamSchema, body: upsertDsaProgressSchema }),
  upsertDsaProgressHandler
);
router.delete(
  '/:problemId',
  validateRequest({ params: problemIdParamSchema }),
  deleteCustomDsaProblemHandler
);

export default router;
