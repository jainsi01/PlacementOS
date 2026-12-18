import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getMyInterviewByIdHandler,
  listAdminInterviewsHandler,
  listMyInterviewsHandler,
  scheduleInterviewHandler,
  updateInterviewHandler,
  updateInterviewPrepNotesHandler,
} from '../controllers/interviewController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createInterviewSchema,
  interviewIdParamSchema,
  listAdminInterviewsQuerySchema,
  listMyInterviewsQuerySchema,
  updateInterviewNotesSchema,
  updateInterviewSchema,
} from '../validators/interviewValidator.js';

export const studentInterviewRouter = Router();
studentInterviewRouter.use(
  authenticate,
  authorize('student'),
  requirePermission(PERMISSIONS.INTERVIEWS_READ_OWN)
);

studentInterviewRouter.get('/me', validateRequest({ query: listMyInterviewsQuerySchema }), listMyInterviewsHandler);
studentInterviewRouter.get('/:id', validateRequest({ params: interviewIdParamSchema }), getMyInterviewByIdHandler);
studentInterviewRouter.patch(
  '/:id/notes',
  validateRequest({ params: interviewIdParamSchema, body: updateInterviewNotesSchema }),
  updateInterviewPrepNotesHandler
);

export const adminInterviewRouter = Router();
adminInterviewRouter.use(
  authenticate,
  authorize('admin'),
  requirePermission(PERMISSIONS.INTERVIEWS_MANAGE_ALL)
);

adminInterviewRouter.get('/', validateRequest({ query: listAdminInterviewsQuerySchema }), listAdminInterviewsHandler);
adminInterviewRouter.post('/', validateRequest({ body: createInterviewSchema }), scheduleInterviewHandler);
adminInterviewRouter.patch(
  '/:id',
  validateRequest({ params: interviewIdParamSchema, body: updateInterviewSchema }),
  updateInterviewHandler
);
