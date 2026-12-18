import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  bulkUpdateStatusHandler,
  createApplicationHandler,
  getMyApplicationByIdHandler,
  listJobApplicantsHandler,
  listMyApplicationsHandler,
  singleUpdateStatusHandler,
  updateApplicationNotesHandler,
  withdrawApplicationHandler,
} from '../controllers/applicationController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  applicationIdParamSchema,
  bulkStatusUpdateSchema,
  createApplicationSchema,
  jobApplicantsParamSchema,
  listJobApplicantsQuerySchema,
  listMyApplicationsQuerySchema,
  singleStatusUpdateSchema,
  updateApplicationNotesSchema,
} from '../validators/applicationValidator.js';

export const studentApplicationRouter = Router();
studentApplicationRouter.use(
  authenticate,
  authorize('student'),
  requirePermission(PERMISSIONS.APPLICATIONS_MANAGE_OWN)
);

studentApplicationRouter.post('/', validateRequest({ body: createApplicationSchema }), createApplicationHandler);
studentApplicationRouter.get('/me', validateRequest({ query: listMyApplicationsQuerySchema }), listMyApplicationsHandler);
studentApplicationRouter.get('/:id', validateRequest({ params: applicationIdParamSchema }), getMyApplicationByIdHandler);
studentApplicationRouter.patch(
  '/:id/notes',
  validateRequest({ params: applicationIdParamSchema, body: updateApplicationNotesSchema }),
  updateApplicationNotesHandler
);
studentApplicationRouter.patch(
  '/:id/withdraw',
  validateRequest({ params: applicationIdParamSchema }),
  withdrawApplicationHandler
);

export const adminApplicationRouter = Router();
adminApplicationRouter.use(
  authenticate,
  authorize('admin'),
  requirePermission(PERMISSIONS.APPLICATIONS_MANAGE_ALL)
);

adminApplicationRouter.get(
  '/jobs/:jobId/applicants',
  validateRequest({ params: jobApplicantsParamSchema, query: listJobApplicantsQuerySchema }),
  listJobApplicantsHandler
);
adminApplicationRouter.patch(
  '/applications/bulk-status',
  validateRequest({ body: bulkStatusUpdateSchema }),
  bulkUpdateStatusHandler
);
adminApplicationRouter.patch(
  '/applications/:id/status',
  validateRequest({ params: applicationIdParamSchema, body: singleStatusUpdateSchema }),
  singleUpdateStatusHandler
);
