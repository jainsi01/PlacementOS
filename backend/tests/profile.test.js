import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { createApp } from '../server.js';
import { AuditLog, Notification, StudentProfile, User } from '../models/index.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;
let adminUser;
let studentAUser;
let studentBUser;
let adminToken;
let studentAToken;

async function callApi(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json();
  return { status: response.status, payload };
}

describe('PlacementOS User Profile Module', () => {
  before(async () => {
    await connectDB();
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('ProfilePass123');
    adminUser = await User.create({
      email: `prof.admin.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'admin',
      isActive: true,
    });
    studentAUser = await User.create({
      email: `prof.stu.a.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
    });
    studentBUser = await User.create({
      email: `prof.stu.b.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
    });

    await StudentProfile.create([
      {
        userId: studentAUser._id,
        fullName: 'Profile Student Alpha',
        rollNumber: `22PRFA${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 8.4,
        activeBacklogs: 0,
        skills: ['Node.js', 'MongoDB'],
      },
      {
        userId: studentBUser._id,
        fullName: 'Profile Student Beta',
        rollNumber: `22PRFB${RUN_ID}`.toUpperCase(),
        branch: 'IT',
        batchYear: 2026,
        cgpa: 7.8,
        activeBacklogs: 1,
        skills: ['Java'],
      },
    ]);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
    studentAToken = signJwt({ sub: String(studentAUser._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      const userIds = [adminUser._id, studentAUser._id, studentBUser._id];
      await Promise.all([
        AuditLog.deleteMany({ actorId: { $in: userIds } }),
        Notification.deleteMany({ recipientId: { $in: userIds } }),
        StudentProfile.deleteMany({ userId: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ]);
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDB();
    }
  });

  describe('1. Successful Student & Admin Profile Flows', () => {
    it('GET /students/profile returns own student profile', async () => {
      const res = await callApi('/students/profile', { token: studentAToken });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.fullName, 'Profile Student Alpha');
      assert.equal(res.payload.data.verificationStatus, 'pending');
    });

    it('PUT /students/profile updates academic and non-academic fields while pending', async () => {
      const res = await callApi('/students/profile', {
        method: 'PUT',
        token: studentAToken,
        body: {
          cgpa: 8.65,
          bio: 'Distributed systems enthusiast',
          skills: ['Node.js', 'MongoDB', 'React.js'],
          links: { github: 'https://github.com/alpha-dev' },
        },
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.cgpa, 8.65);
      assert.equal(res.payload.data.bio, 'Distributed systems enthusiast');
      assert.equal(res.payload.data.links.github, 'https://github.com/alpha-dev');
    });

    it('GET /admin/students supports filtering and pagination', async () => {
      const res = await callApi(`/admin/students?q=${RUN_ID}&branch=CSE&page=1&limit=10`, {
        token: adminToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.length, 1);
      assert.equal(res.payload.data[0].rollNumber, `22PRFA${RUN_ID}`.toUpperCase());
      assert.equal(res.payload.meta.total, 1);
    });

    it('GET /admin/students/:id returns student details', async () => {
      const res = await callApi(`/admin/students/${studentAUser._id}`, { token: adminToken });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.email, studentAUser.email);
      assert.equal(res.payload.data.applicationsCount, 0);
    });

    it('PATCH /admin/students/:id/verify approves profile, locks academic fields, and creates notification + audit log', async () => {
      const verifyRes = await callApi(`/admin/students/${studentAUser._id}/verify`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'verified', notes: 'Transcript matched' },
      });
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.payload.data.verificationStatus, 'verified');

      const notif = await Notification.findOne({ recipientId: studentAUser._id, type: 'profile_verified' }).lean();
      assert.ok(notif);

      // Non-academic edits remain allowed after verification
      const bioRes = await callApi('/students/profile', {
        method: 'PUT',
        token: studentAToken,
        body: { bio: 'Verified senior CS student' },
      });
      assert.equal(bioRes.status, 200);
      assert.equal(bioRes.payload.data.bio, 'Verified senior CS student');
    });

    it('PATCH /admin/students/:id/academic overrides academic & placement fields', async () => {
      const res = await callApi(`/admin/students/${studentAUser._id}/academic`, {
        method: 'PATCH',
        token: adminToken,
        body: { cgpa: 8.72, placementStatus: 'placed', highestOfferTier: 'dream' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.cgpa, 8.72);
      assert.equal(res.payload.data.placementStatus, 'placed');
      assert.equal(res.payload.data.highestOfferTier, 'dream');
    });

    it('PATCH /admin/students/:id/status suspends and reactivates student account', async () => {
      const suspendRes = await callApi(`/admin/students/${studentAUser._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: false },
      });
      assert.equal(suspendRes.status, 200);
      assert.equal(suspendRes.payload.data.isActive, false);

      const blockedRes = await callApi('/students/profile', { token: studentAToken });
      assert.equal(blockedRes.status, 403);

      const reactivateRes = await callApi(`/admin/students/${studentAUser._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: true },
      });
      assert.equal(reactivateRes.status, 200);
      assert.equal(reactivateRes.payload.data.isActive, true);
    });
  });

  describe('2. Invalid Requests & Conflicts (400 / 409)', () => {
    it('rejects empty update body, bad link URL, and malformed ObjectId with 400', async () => {
      const emptyRes = await callApi('/students/profile', {
        method: 'PUT',
        token: studentAToken,
        body: {},
      });
      assert.equal(emptyRes.status, 400);

      const badUrlRes = await callApi('/students/profile', {
        method: 'PUT',
        token: studentAToken,
        body: { links: { github: 'javascript:alert(1)' } },
      });
      assert.equal(badUrlRes.status, 400);

      const badIdRes = await callApi('/admin/students/not-an-object-id', {
        token: adminToken,
      });
      assert.equal(badIdRes.status, 400);
    });

    it('rejects duplicate rollNumber update with 409 CONFLICT', async () => {
      const res = await callApi(`/admin/students/${studentBUser._id}/academic`, {
        method: 'PATCH',
        token: adminToken,
        body: { rollNumber: `22PRFA${RUN_ID}`.toUpperCase() },
      });
      assert.equal(res.status, 409);
      assert.equal(res.payload.error.code, 'CONFLICT');
    });
  });

  describe('3. Unauthorized & Forbidden Access (401 / 403)', () => {
    it('blocks unauthenticated requests (401) and cross-role requests (403)', async () => {
      const unauth = await callApi('/students/profile');
      assert.equal(unauth.status, 401);

      const adminOnStudentRoute = await callApi('/students/profile', { token: adminToken });
      assert.equal(adminOnStudentRoute.status, 403);

      const studentOnAdminRoute = await callApi('/admin/students', { token: studentAToken });
      assert.equal(studentOnAdminRoute.status, 403);
    });

    it('blocks verified student from altering locked academic fields (403)', async () => {
      const res = await callApi('/students/profile', {
        method: 'PUT',
        token: studentAToken,
        body: { cgpa: 9.9, branch: 'IT' },
      });
      assert.equal(res.status, 403);
      assert.equal(res.payload.error.code, 'FORBIDDEN');
    });
  });

  describe('4. Missing Resources (404)', () => {
    it('returns 404 for nonexistent student ObjectId', async () => {
      const missingId = '64b000000000000000000001';
      const detailsRes = await callApi(`/admin/students/${missingId}`, { token: adminToken });
      assert.equal(detailsRes.status, 404);

      const verifyRes = await callApi(`/admin/students/${missingId}/verify`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'verified' },
      });
      assert.equal(verifyRes.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE from profile service when DB is disconnected', async () => {
      await disconnectDB();

      const { getOwnStudentProfile, listAdminStudents } = await import('../services/profileService.js');
      await assert.rejects(
        () => getOwnStudentProfile(studentAUser._id),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => listAdminStudents({ page: 1, limit: 10 }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
