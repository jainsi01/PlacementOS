import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createJobHandler,
  deleteJobHandler,
  getAdminJobByIdHandler,
  getStudentJobByIdHandler,
  listAdminJobsHandler,
  listStudentJobsHandler,
  updateJobHandler,
  updateJobStatusHandler,
} from '../controllers/jobController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createJobSchema,
  jobIdParamSchema,
  listAdminJobsQuerySchema,
  listStudentJobsQuerySchema,
  updateJobSchema,
  updateJobStatusSchema,
} from '../validators/jobValidator.js';

export const studentJobRouter = Router();
studentJobRouter.use(authenticate, authorize('student'), requirePermission(PERMISSIONS.JOBS_READ));

studentJobRouter.get('/', validateRequest({ query: listStudentJobsQuerySchema }), listStudentJobsHandler);
studentJobRouter.get('/:id', validateRequest({ params: jobIdParamSchema }), getStudentJobByIdHandler);

export const adminJobRouter = Router();
adminJobRouter.use(authenticate, authorize('admin'), requirePermission(PERMISSIONS.JOBS_MANAGE));

adminJobRouter.get('/', validateRequest({ query: listAdminJobsQuerySchema }), listAdminJobsHandler);
adminJobRouter.get('/:id', validateRequest({ params: jobIdParamSchema }), getAdminJobByIdHandler);
adminJobRouter.post('/', validateRequest({ body: createJobSchema }), createJobHandler);
adminJobRouter.put(
  '/:id',
  validateRequest({ params: jobIdParamSchema, body: updateJobSchema }),
  updateJobHandler
);
adminJobRouter.patch(
  '/:id/status',
  validateRequest({ params: jobIdParamSchema, body: updateJobStatusSchema }),
  updateJobStatusHandler
);
adminJobRouter.delete('/:id', validateRequest({ params: jobIdParamSchema }), deleteJobHandler);
