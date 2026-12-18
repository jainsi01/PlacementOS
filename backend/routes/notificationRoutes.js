import { Router } from 'express';
import {
  deleteMyNotificationHandler,
  listMyNotificationsHandler,
  markAllNotificationsReadHandler,
  markNotificationReadHandler,
} from '../controllers/notificationController.js';
import { authenticate } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from '../validators/notificationValidator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  validateRequest({ query: listNotificationsQuerySchema }),
  listMyNotificationsHandler
);

router.patch('/read-all', markAllNotificationsReadHandler);

router.patch(
  '/:notificationId/read',
  validateRequest({ params: notificationIdParamSchema }),
  markNotificationReadHandler
);

router.delete(
  '/:notificationId',
  validateRequest({ params: notificationIdParamSchema }),
  deleteMyNotificationHandler
);

export default router;
