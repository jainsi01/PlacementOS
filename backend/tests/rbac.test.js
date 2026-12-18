import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { PERMISSIONS } from '../config/permissions.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { authenticate, requireOwnership, requirePermission, requireVerifiedStudent } from '../middleware/auth.js';
import { AuditLog, StudentProfile, User } from '../models/index.js';
import { createApp } from '../server.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let mainServer;
let mainBaseUrl;
let guardServer;
let guardBaseUrl;

let adminUser;
let studentAUser;
let studentBUser;
let adminToken;
let studentAToken;
let studentBToken;

async function callJson(base, path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json();
  return { status: res.status, payload };
}

describe('PlacementOS Role-Based Authorization (RBAC) Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      mainServer = app.listen(0, () => {
        mainBaseUrl = `http://127.0.0.1:${mainServer.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('RbacPass123');
    adminUser = await User.create({
      email: `rbac.admin.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'admin',
      isActive: true,
    });
    studentAUser = await User.create({
      email: `rbac.stu.a.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
      refreshTokenHash: 'initial_refresh_hash',
    });
    studentBUser = await User.create({
      email: `rbac.stu.b.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
    });

    await StudentProfile.create([
      {
        userId: studentAUser._id,
        fullName: 'RBAC Verified Student',
        rollNumber: `22RBACA${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 8.8,
        verificationStatus: 'verified',
      },
      {
        userId: studentBUser._id,
        fullName: 'RBAC Pending Student',
        rollNumber: `22RBACB${RUN_ID}`.toUpperCase(),
        branch: 'IT',
        batchYear: 2026,
        cgpa: 8.1,
        verificationStatus: 'pending',
      },
    ]);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
    studentAToken = signJwt({ sub: String(studentAUser._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
    studentBToken = signJwt({ sub: String(studentBUser._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');

    // Dedicated test harness app to verify reusable requirePermission, requireOwnership, and requireVerifiedStudent guards
    const guardApp = express();
    const fakeDocs = new Map([
      ['doc-a', { ownerId: studentAUser._id }],
    ]);

    guardApp.get(
      '/guard/perm-admin',
      authenticate,
      requirePermission(PERMISSIONS.RBAC_MANAGE),
      (_req, res) => res.json({ success: true, data: { ok: true } })
    );
    guardApp.get(
      '/guard/owned/:docId',
      authenticate,
      requireOwnership((req) => fakeDocs.get(req.params.docId)?.ownerId || null),
      (_req, res) => res.json({ success: true, data: { ok: true } })
    );
    guardApp.get(
      '/guard/verified-student',
      authenticate,
      requireVerifiedStudent,
      (_req, res) => res.json({ success: true, data: { ok: true } })
    );
    guardApp.use(errorHandler);

    await new Promise((resolve) => {
      guardServer = guardApp.listen(0, () => {
        guardBaseUrl = `http://127.0.0.1:${guardServer.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      const userIds = [adminUser._id, studentAUser._id, studentBUser._id];
      await Promise.all([
        AuditLog.deleteMany({ actorId: { $in: userIds } }),
        StudentProfile.deleteMany({ userId: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ]);
    } finally {
      if (mainServer) await new Promise((resolve) => mainServer.close(resolve));
      if (guardServer) await new Promise((resolve) => guardServer.close(resolve));
      await disconnectDB();
    }
  });

  describe('1. Reusable Middleware Guards (Permissions, Anti-IDOR Ownership, Verification Gate)', () => {
    it('enforces requirePermission cleanly for admin vs student', async () => {
      const okRes = await callJson(guardBaseUrl, '/guard/perm-admin', { token: adminToken });
      assert.equal(okRes.status, 200);

      const deniedRes = await callJson(guardBaseUrl, '/guard/perm-admin', { token: studentAToken });
      assert.equal(deniedRes.status, 403);
    });

    it('enforces anti-IDOR requireOwnership (owner + admin allowed, other student 403, missing 404)', async () => {
      const ownerRes = await callJson(guardBaseUrl, '/guard/owned/doc-a', { token: studentAToken });
      assert.equal(ownerRes.status, 200);

      const adminRes = await callJson(guardBaseUrl, '/guard/owned/doc-a', { token: adminToken });
      assert.equal(adminRes.status, 200);

      const otherRes = await callJson(guardBaseUrl, '/guard/owned/doc-a', { token: studentBToken });
      assert.equal(otherRes.status, 403);

      const missingRes = await callJson(guardBaseUrl, '/guard/owned/missing-doc', { token: studentAToken });
      assert.equal(missingRes.status, 404);
    });

    it('enforces requireVerifiedStudent (verified 200, pending 403, admin 403)', async () => {
      const verifiedRes = await callJson(guardBaseUrl, '/guard/verified-student', { token: studentAToken });
      assert.equal(verifiedRes.status, 200);

      const pendingRes = await callJson(guardBaseUrl, '/guard/verified-student', { token: studentBToken });
      assert.equal(pendingRes.status, 403);

      const adminRes = await callJson(guardBaseUrl, '/guard/verified-student', { token: adminToken });
      assert.equal(adminRes.status, 403);
    });
  });

  describe('2. Successful RBAC Policy & User Role Management Endpoints', () => {
    it('GET /rbac/me returns own role and permissions for student and admin', async () => {
      const stuRes = await callJson(mainBaseUrl, '/rbac/me', { token: studentAToken });
      assert.equal(stuRes.status, 200);
      assert.equal(stuRes.payload.data.role, 'student');
      assert.ok(stuRes.payload.data.permissions.includes(PERMISSIONS.PROFILE_READ_OWN));
      assert.ok(!stuRes.payload.data.permissions.includes(PERMISSIONS.RBAC_MANAGE));

      const admRes = await callJson(mainBaseUrl, '/rbac/me', { token: adminToken });
      assert.equal(admRes.status, 200);
      assert.equal(admRes.payload.data.role, 'admin');
      assert.ok(admRes.payload.data.permissions.includes(PERMISSIONS.RBAC_MANAGE));
    });

    it('GET /admin/rbac/policies returns role-permission matrix with live counts', async () => {
      const res = await callJson(mainBaseUrl, '/admin/rbac/policies', { token: adminToken });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.roles.length, 2);
      const adminRoleEntry = res.payload.data.roles.find((r) => r.role === 'admin');
      assert.ok(adminRoleEntry.counts.active >= 1);
    });

    it('GET /admin/rbac/users returns paginated & filtered accounts', async () => {
      const res = await callJson(mainBaseUrl, `/admin/rbac/users?q=${RUN_ID}&role=student&page=1&limit=10`, {
        token: adminToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.length, 2);
      assert.equal(res.payload.meta.total, 2);
    });

    it('PATCH /admin/rbac/users/:id/role updates role, revokes refresh hash, and logs AuditLog', async () => {
      const promoteRes = await callJson(mainBaseUrl, `/admin/rbac/users/${studentAUser._id}/role`, {
        method: 'PATCH',
        token: adminToken,
        body: { role: 'admin' },
      });
      assert.equal(promoteRes.status, 200);
      assert.equal(promoteRes.payload.data.role, 'admin');

      const dbUser = await User.findById(studentAUser._id).select('+refreshTokenHash').lean();
      assert.equal(dbUser.refreshTokenHash, null);

      const audit = await AuditLog.findOne({
        actorId: adminUser._id,
        action: 'USER_ROLE_UPDATED',
        targetId: String(studentAUser._id),
      }).lean();
      assert.ok(audit);

      // Revert role back to student
      const demoteRes = await callJson(mainBaseUrl, `/admin/rbac/users/${studentAUser._id}/role`, {
        method: 'PATCH',
        token: adminToken,
        body: { role: 'student' },
      });
      assert.equal(demoteRes.status, 200);
      assert.equal(demoteRes.payload.data.role, 'student');
    });

    it('PATCH /admin/rbac/users/:id/status suspends and reactivates target user', async () => {
      const suspRes = await callJson(mainBaseUrl, `/admin/rbac/users/${studentBUser._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: false },
      });
      assert.equal(suspRes.status, 200);
      assert.equal(suspRes.payload.data.isActive, false);

      const blockedAttempt = await callJson(mainBaseUrl, '/rbac/me', { token: studentBToken });
      assert.equal(blockedAttempt.status, 403);

      const reactivateRes = await callJson(mainBaseUrl, `/admin/rbac/users/${studentBUser._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: true },
      });
      assert.equal(reactivateRes.status, 200);
      assert.equal(reactivateRes.payload.data.isActive, true);
    });
  });

  describe('3. Invalid Requests & Self-Lockout Guards (400)', () => {
    it('rejects invalid userId, unsupported role, and bad pagination limit', async () => {
      const badId = await callJson(mainBaseUrl, '/admin/rbac/users/not-valid/role', {
        method: 'PATCH',
        token: adminToken,
        body: { role: 'admin' },
      });
      assert.equal(badId.status, 400);

      const badRole = await callJson(mainBaseUrl, `/admin/rbac/users/${studentAUser._id}/role`, {
        method: 'PATCH',
        token: adminToken,
        body: { role: 'superadmin' },
      });
      assert.equal(badRole.status, 400);

      const badLimit = await callJson(mainBaseUrl, '/admin/rbac/users?limit=999', {
        token: adminToken,
      });
      assert.equal(badLimit.status, 400);
    });

    it('prevents admin from self-demoting or self-suspending (400)', async () => {
      const selfDemote = await callJson(mainBaseUrl, `/admin/rbac/users/${adminUser._id}/role`, {
        method: 'PATCH',
        token: adminToken,
        body: { role: 'student' },
      });
      assert.equal(selfDemote.status, 400);
      assert.equal(selfDemote.payload.error.code, 'SELF_ROLE_CHANGE_FORBIDDEN');

      const selfSuspend = await callJson(mainBaseUrl, `/admin/rbac/users/${adminUser._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: false },
      });
      assert.equal(selfSuspend.status, 400);
      assert.equal(selfSuspend.payload.error.code, 'SELF_SUSPEND_FORBIDDEN');
    });
  });

  describe('4. Unauthorized & Missing Resource Cases (401 / 403 / 404)', () => {
    it('rejects unauthenticated requests (401) and student accessing admin RBAC routes (403)', async () => {
      const unauth = await callJson(mainBaseUrl, '/rbac/me');
      assert.equal(unauth.status, 401);

      const studentAccess = await callJson(mainBaseUrl, '/admin/rbac/policies', { token: studentAToken });
      assert.equal(studentAccess.status, 403);
    });

    it('returns 404 when updating role or status of nonexistent user', async () => {
      const missingId = '64b000000000000000000009';
      const res = await callJson(mainBaseUrl, `/admin/rbac/users/${missingId}/role`, {
        method: 'PATCH',
        token: adminToken,
        body: { role: 'admin' },
      });
      assert.equal(res.status, 404);
      assert.equal(res.payload.error.code, 'NOT_FOUND');
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const { getRbacPoliciesSummary, listRbacUsers } = await import('../services/rbacService.js');
      await assert.rejects(
        () => getRbacPoliciesSummary(),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => listRbacUsers({ page: 1, limit: 10 }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
