import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { Notification, User } from '../models/index.js';
import { createApp } from '../server.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;
let adminUser;
let studentA;
let studentB;
let adminToken;
let tokenA;
let tokenB;

let notifA1;
let notifA2;
let notifA3;
let notifB1;

async function callApi(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json();
  return { status: res.status, payload };
}

describe('PlacementOS Notifications Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('NotifPass123');
    [adminUser, studentA, studentB] = await User.create([
      { email: `notif.admin.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'admin', isActive: true },
      { email: `notif.stu.a.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `notif.stu.b.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
    ]);

    [notifA1, notifA2, notifA3, notifB1] = await Notification.create([
      {
        recipientId: studentA._id,
        type: 'application_update',
        title: `Shortlisted ${RUN_ID}`,
        message: 'You were shortlisted for SDE I.',
        linkUrl: '/student/applications',
        isRead: false,
      },
      {
        recipientId: studentA._id,
        type: 'interview_scheduled',
        title: `Technical Round ${RUN_ID}`,
        message: 'Interview scheduled for tomorrow at 10 AM.',
        linkUrl: '/student/applications',
        isRead: false,
      },
      {
        recipientId: studentA._id,
        type: 'announcement',
        title: `Placement Briefing ${RUN_ID}`,
        message: 'Mandatory orientation session.',
        linkUrl: '',
        isRead: true,
      },
      {
        recipientId: studentB._id,
        type: 'profile_verified',
        title: `Profile Verified ${RUN_ID}`,
        message: 'Your academic profile is verified.',
        linkUrl: '/student/profile',
        isRead: false,
      },
    ]);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET);
    tokenA = signJwt({ sub: String(studentA._id), role: 'student' }, env.JWT_ACCESS_SECRET);
    tokenB = signJwt({ sub: String(studentB._id), role: 'student' }, env.JWT_ACCESS_SECRET);
  });

  after(async () => {
    try {
      const testUserIds = [adminUser?._id, studentA?._id, studentB?._id].filter(Boolean);
      await Notification.deleteMany({ recipientId: { $in: testUserIds } });
      await User.deleteMany({ _id: { $in: testUserIds } });
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDB();
    }
  });

  describe('1. Successful Requests', () => {
    it('lists own notifications with unreadCount, filters, and pagination (200)', async () => {
      const allRes = await callApi('/notifications?page=1&limit=2', { token: tokenA });
      assert.equal(allRes.status, 200);
      assert.equal(allRes.payload.success, true);
      assert.equal(allRes.payload.data.notifications.length, 2);
      assert.equal(allRes.payload.data.unreadCount, 2);
      assert.equal(allRes.payload.meta.total, 3);
      assert.equal(allRes.payload.meta.totalPages, 2);

      const unreadFiltered = await callApi('/notifications?isRead=false', { token: tokenA });
      assert.equal(unreadFiltered.status, 200);
      assert.equal(unreadFiltered.payload.data.notifications.length, 2);

      const typeFiltered = await callApi('/notifications?type=interview_scheduled', { token: tokenA });
      assert.equal(typeFiltered.status, 200);
      assert.equal(typeFiltered.payload.data.notifications.length, 1);
      assert.equal(typeFiltered.payload.data.notifications[0].id, String(notifA2._id));
    });

    it('marks single notification read idempotently and marks all remaining read (200)', async () => {
      const markOne = await callApi(`/notifications/${notifA1._id}/read`, {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(markOne.status, 200);
      assert.equal(markOne.payload.data.notification.isRead, true);
      assert.equal(markOne.payload.data.unreadCount, 1);

      const markOneAgain = await callApi(`/notifications/${notifA1._id}/read`, {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(markOneAgain.status, 200);
      assert.equal(markOneAgain.payload.data.unreadCount, 1);

      const markAll = await callApi('/notifications/read-all', {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(markAll.status, 200);
      assert.equal(markAll.payload.data.modifiedCount, 1);
      assert.equal(markAll.payload.data.unreadCount, 0);
    });

    it('deletes own notification cleanly (200)', async () => {
      const delRes = await callApi(`/notifications/${notifA3._id}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.payload.data.deleted, true);

      const doc = await Notification.findById(notifA3._id);
      assert.equal(doc, null);
    });
  });

  describe('2. Invalid Requests (400)', () => {
    it('rejects malformed notificationId and invalid query filters', async () => {
      const badReadId = await callApi('/notifications/not-valid-id/read', {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(badReadId.status, 400);

      const badDeleteId = await callApi('/notifications/not-valid-id', {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(badDeleteId.status, 400);

      const badType = await callApi('/notifications?type=unknown_type', { token: tokenA });
      assert.equal(badType.status, 400);

      const badIsRead = await callApi('/notifications?isRead=maybe', { token: tokenA });
      assert.equal(badIsRead.status, 400);
    });
  });

  describe('3. Unauthorized & Anti-IDOR Enforcement (401 / 403)', () => {
    it('rejects unauthenticated access (401)', async () => {
      const unauthGet = await callApi('/notifications');
      assert.equal(unauthGet.status, 401);

      const unauthReadAll = await callApi('/notifications/read-all', { method: 'PATCH' });
      assert.equal(unauthReadAll.status, 401);
    });

    it('isolates inboxes and blocks cross-user read/delete attempts (403 IDOR)', async () => {
      const listB = await callApi('/notifications', { token: tokenB });
      assert.equal(listB.status, 200);
      assert.equal(listB.payload.data.notifications.length, 1);
      assert.equal(listB.payload.data.notifications[0].id, String(notifB1._id));

      const idorReadByStudent = await callApi(`/notifications/${notifA2._id}/read`, {
        method: 'PATCH',
        token: tokenB,
      });
      assert.equal(idorReadByStudent.status, 403);

      const idorDeleteByAdmin = await callApi(`/notifications/${notifA2._id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(idorDeleteByAdmin.status, 403);
    });
  });

  describe('4. Missing Resources (404)', () => {
    it('returns 404 for nonexistent notificationId on PATCH or DELETE', async () => {
      const missingId = '64b000000000000000000077';

      const missingRead = await callApi(`/notifications/${missingId}/read`, {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(missingRead.status, 404);

      const missingDelete = await callApi(`/notifications/${missingId}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(missingDelete.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const {
        listMyNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        deleteMyNotification,
      } = await import('../services/notificationService.js');

      await assert.rejects(
        () => listMyNotifications({ userId: studentA._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => markNotificationRead({ userId: studentA._id, notificationId: String(notifA2._id) }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => markAllNotificationsRead({ userId: studentA._id }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => deleteMyNotification({ userId: studentA._id, notificationId: String(notifA2._id) }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
