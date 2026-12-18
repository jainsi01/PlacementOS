import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getAuditLogsHandler,
  getDatabaseOverviewHandler,
  getModelDetailsHandler,
  syncIndexesHandler,
} from '../controllers/databaseController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  auditLogsQuerySchema,
  modelParamSchema,
  overviewQuerySchema,
  syncIndexesBodySchema,
} from '../validators/databaseValidator.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get(
  '/database/overview',
  requirePermission(PERMISSIONS.DATABASE_MANAGE),
  validateRequest({ query: overviewQuerySchema }),
  getDatabaseOverviewHandler
);
router.get(
  '/database/models/:modelName',
  requirePermission(PERMISSIONS.DATABASE_MANAGE),
  validateRequest({ params: modelParamSchema }),
  getModelDetailsHandler
);
router.post(
  '/database/indexes/sync',
  requirePermission(PERMISSIONS.DATABASE_MANAGE),
  validateRequest({ body: syncIndexesBodySchema }),
  syncIndexesHandler
);
router.get(
  '/audit-logs',
  requirePermission(PERMISSIONS.AUDIT_READ),
  validateRequest({ query: auditLogsQuerySchema }),
  getAuditLogsHandler
);

export default router;
