import {
  deleteMyNotification,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listMyNotificationsHandler = asyncHandler(async (req, res) => {
  const result = await listMyNotifications({
    userId: req.user.id,
    query: req.validated.query,
  });

  res.status(200).json({
    success: true,
    data: {
      notifications: result.notifications,
      unreadCount: result.unreadCount,
    },
    meta: result.meta,
  });
});

export const markNotificationReadHandler = asyncHandler(async (req, res) => {
  const data = await markNotificationRead({
    userId: req.user.id,
    notificationId: req.validated.params.notificationId,
  });

  res.status(200).json({ success: true, data });
});

export const markAllNotificationsReadHandler = asyncHandler(async (req, res) => {
  const data = await markAllNotificationsRead({
    userId: req.user.id,
  });

  res.status(200).json({ success: true, data });
});

export const deleteMyNotificationHandler = asyncHandler(async (req, res) => {
  const data = await deleteMyNotification({
    userId: req.user.id,
    notificationId: req.validated.params.notificationId,
  });

  res.status(200).json({ success: true, data });
});
