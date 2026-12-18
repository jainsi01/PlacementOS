import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getAdminStudentDetailsHandler,
  listAdminStudentsHandler,
  overrideAdminStudentAcademicHandler,
  updateAdminStudentStatusHandler,
  verifyAdminStudentHandler,
} from '../controllers/profileController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  adminAcademicOverrideSchema,
  adminListStudentsQuerySchema,
  adminStudentStatusSchema,
  adminVerifyStudentSchema,
  studentIdParamSchema,
} from '../validators/profileValidator.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get(
  '/',
  requirePermission(PERMISSIONS.STUDENTS_READ),
  validateRequest({ query: adminListStudentsQuerySchema }),
  listAdminStudentsHandler
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.STUDENTS_READ),
  validateRequest({ params: studentIdParamSchema }),
  getAdminStudentDetailsHandler
);
router.patch(
  '/:id/verify',
  requirePermission(PERMISSIONS.STUDENTS_VERIFY),
  validateRequest({ params: studentIdParamSchema, body: adminVerifyStudentSchema }),
  verifyAdminStudentHandler
);
router.patch(
  '/:id/academic',
  requirePermission(PERMISSIONS.STUDENTS_MANAGE),
  validateRequest({ params: studentIdParamSchema, body: adminAcademicOverrideSchema }),
  overrideAdminStudentAcademicHandler
);
router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.STUDENTS_MANAGE),
  validateRequest({ params: studentIdParamSchema, body: adminStudentStatusSchema }),
  updateAdminStudentStatusHandler
);

export default router;
