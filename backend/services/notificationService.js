import mongoose from 'mongoose';
import { Notification } from '../models/index.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatNotification(doc) {
  return {
    id: String(doc._id),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    linkUrl: doc.linkUrl || '',
    isRead: Boolean(doc.isRead),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function createNotification({ recipientId, type, title, message, linkUrl = '' }) {
  assertDbReady();
  const doc = await Notification.create({
    recipientId,
    type,
    title,
    message,
    linkUrl,
  });
  return formatNotification(doc);
}

export async function listMyNotifications({ userId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = { recipientId: userId };

  if (query.type) {
    filter.type = query.type;
  }
  if (query.isRead === 'true') {
    filter.isRead = true;
  } else if (query.isRead === 'false') {
    filter.isRead = false;
  }

  const [total, unreadCount, docs] = await Promise.all([
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId: userId, isRead: false }),
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
  ]);

  return {
    notifications: docs.map(formatNotification),
    unreadCount,
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function markNotificationRead({ userId, notificationId }) {
  assertDbReady();

  const doc = await Notification.findById(notificationId);
  if (!doc) {
    throw new NotFoundError('Notification not found.');
  }

  if (String(doc.recipientId) !== String(userId)) {
    throw new ForbiddenError('You do not have access to this notification.');
  }

  if (!doc.isRead) {
    doc.isRead = true;
    await doc.save();
  }

  const unreadCount = await Notification.countDocuments({ recipientId: userId, isRead: false });

  return {
    notification: formatNotification(doc),
    unreadCount,
  };
}

export async function markAllNotificationsRead({ userId }) {
  assertDbReady();

  const result = await Notification.updateMany(
    { recipientId: userId, isRead: false },
    { $set: { isRead: true } }
  );

  return {
    modifiedCount: result.modifiedCount ?? 0,
    unreadCount: 0,
  };
}

export async function deleteMyNotification({ userId, notificationId }) {
  assertDbReady();

  const doc = await Notification.findById(notificationId);
  if (!doc) {
    throw new NotFoundError('Notification not found.');
  }

  if (String(doc.recipientId) !== String(userId)) {
    throw new ForbiddenError('You do not have permission to delete this notification.');
  }

  await Notification.deleteOne({ _id: doc._id });
  const unreadCount = await Notification.countDocuments({ recipientId: userId, isRead: false });

  return {
    deleted: true,
    id: String(doc._id),
    unreadCount,
  };
}
