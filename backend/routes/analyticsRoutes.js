import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getAdminAnalyticsOverviewHandler,
  getStudentDashboardHandler,
  getStudentProgressHandler,
} from '../controllers/analyticsController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  adminOverviewQuerySchema,
  studentProgressQuerySchema,
} from '../validators/analyticsValidator.js';

export const studentAnalyticsRouter = Router();
studentAnalyticsRouter.use(authenticate, authorize('student'));

studentAnalyticsRouter.get('/student/dashboard', getStudentDashboardHandler);
studentAnalyticsRouter.get(
  '/student/progress',
  validateRequest({ query: studentProgressQuerySchema }),
  getStudentProgressHandler
);

export const adminAnalyticsRouter = Router();
adminAnalyticsRouter.use(
  authenticate,
  authorize('admin'),
  requirePermission(PERMISSIONS.ANALYTICS_ADMIN_READ)
);

adminAnalyticsRouter.get(
  '/overview',
  validateRequest({ query: adminOverviewQuerySchema }),
  getAdminAnalyticsOverviewHandler
);
