import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { createApp } from '../server.js';
import { AuditLog, StudentProfile, User } from '../models/index.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;

const testEmails = [
  `auth.student.${RUN_ID}@placementos.test`,
  `auth.dup.roll.${RUN_ID}@placementos.test`,
  `auth.admin.${RUN_ID}@placementos.test`,
  `auth.suspended.${RUN_ID}@placementos.test`,
  `auth.deleted.${RUN_ID}@placementos.test`,
];

let suspendedUser;
let deletedUser;

function extractRefreshCookie(response) {
  const setCookie = response.headers.get('set-cookie') || '';
  const match = setCookie.match(/refreshToken=([^;]+)/);
  return match ? `refreshToken=${match[1]}` : '';
}

async function callApi(path, { method = 'GET', token, cookie, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json();
  return {
    status: response.status,
    payload,
    refreshCookie: extractRefreshCookie(response),
  };
}

describe('PlacementOS Authentication Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const [adminHash, suspHash, delHash] = await Promise.all([
      hashPassword('AdminPass123'),
      hashPassword('SuspPass123'),
      hashPassword('DeletePass123'),
    ]);

    await User.create({
      email: `auth.admin.${RUN_ID}@placementos.test`,
      passwordHash: adminHash,
      role: 'admin',
      isActive: true,
    });

    suspendedUser = await User.create({
      email: `auth.suspended.${RUN_ID}@placementos.test`,
      passwordHash: suspHash,
      role: 'student',
      isActive: false,
    });

    deletedUser = await User.create({
      email: `auth.deleted.${RUN_ID}@placementos.test`,
      passwordHash: delHash,
      role: 'student',
      isActive: true,
    });
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      const users = await User.find({ email: { $in: testEmails } }).select('_id').lean();
      const userIds = users.map((u) => u._id);
      await Promise.all([
        AuditLog.deleteMany({ actorId: { $in: userIds } }),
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

  describe('1. Successful Authentication Flows', () => {
    let studentAccessToken;
    let firstRefreshCookie;
    let secondRefreshCookie;

    it('POST /auth/register creates student + profile, ignores role coercion, and sets HttpOnly cookie', async () => {
      const res = await callApi('/auth/register', {
        method: 'POST',
        body: {
          email: `auth.student.${RUN_ID}@placementos.test`,
          password: 'Password123',
          role: 'admin',
          fullName: 'Auth Test Student',
          rollNumber: `22AUTH${RUN_ID}`,
          branch: 'CSE',
          batchYear: 2026,
          cgpa: 8.9,
          activeBacklogs: 0,
          skills: ['React.js', 'Node.js'],
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.payload.success, true);
      assert.equal(res.payload.data.user.role, 'student');
      assert.equal(res.payload.data.profile.verificationStatus, 'pending');
      assert.ok(res.payload.data.accessToken);
      assert.ok(res.refreshCookie.startsWith('refreshToken='));

      studentAccessToken = res.payload.data.accessToken;
      firstRefreshCookie = res.refreshCookie;
    });

    it('GET /auth/me returns current authenticated user and student profile', async () => {
      const res = await callApi('/auth/me', { token: studentAccessToken });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.user.email, `auth.student.${RUN_ID}@placementos.test`);
      assert.equal(res.payload.data.profile.rollNumber, `22AUTH${RUN_ID}`.toUpperCase());
    });

    it('POST /auth/refresh rotates refresh token and detects reuse of prior refresh token', async () => {
      const refreshRes = await callApi('/auth/refresh', {
        method: 'POST',
        cookie: firstRefreshCookie,
      });
      assert.equal(refreshRes.status, 200);
      assert.ok(refreshRes.payload.data.accessToken);
      assert.ok(refreshRes.refreshCookie);
      assert.notEqual(refreshRes.refreshCookie, firstRefreshCookie);
      secondRefreshCookie = refreshRes.refreshCookie;

      // Reusing the old refresh token must fail and revoke active refresh session
      const reuseRes = await callApi('/auth/refresh', {
        method: 'POST',
        cookie: firstRefreshCookie,
      });
      assert.equal(reuseRes.status, 401);
      assert.equal(reuseRes.payload.error.code, 'REFRESH_TOKEN_REUSED');

      // Second cookie should now also be revoked due to reuse detection
      const revokedRes = await callApi('/auth/refresh', {
        method: 'POST',
        cookie: secondRefreshCookie,
      });
      assert.equal(revokedRes.status, 401);
    });

    it('POST /auth/login authenticates student & admin and POST /auth/change-password rotates credentials', async () => {
      const loginRes = await callApi('/auth/login', {
        method: 'POST',
        body: {
          email: `auth.student.${RUN_ID}@placementos.test`,
          password: 'Password123',
          roleHint: 'student',
        },
      });
      assert.equal(loginRes.status, 200);
      assert.ok(loginRes.payload.data.accessToken);

      const changeRes = await callApi('/auth/change-password', {
        method: 'POST',
        token: loginRes.payload.data.accessToken,
        body: {
          currentPassword: 'Password123',
          newPassword: 'NewPassword456',
        },
      });
      assert.equal(changeRes.status, 200);
      assert.ok(changeRes.payload.data.accessToken);

      const oldLogin = await callApi('/auth/login', {
        method: 'POST',
        body: { email: `auth.student.${RUN_ID}@placementos.test`, password: 'Password123' },
      });
      assert.equal(oldLogin.status, 401);

      const newLogin = await callApi('/auth/login', {
        method: 'POST',
        body: { email: `auth.student.${RUN_ID}@placementos.test`, password: 'NewPassword456' },
      });
      assert.equal(newLogin.status, 200);

      const logoutRes = await callApi('/auth/logout', {
        method: 'POST',
        cookie: newLogin.refreshCookie,
      });
      assert.equal(logoutRes.status, 200);

      const postLogoutRefresh = await callApi('/auth/refresh', {
        method: 'POST',
        cookie: newLogin.refreshCookie,
      });
      assert.equal(postLogoutRefresh.status, 401);

      const adminLogin = await callApi('/auth/login', {
        method: 'POST',
        body: {
          email: `auth.admin.${RUN_ID}@placementos.test`,
          password: 'AdminPass123',
          roleHint: 'admin',
        },
      });
      assert.equal(adminLogin.status, 200);
      assert.equal(adminLogin.payload.data.user.role, 'admin');
      assert.equal(adminLogin.payload.data.profile, null);
    });
  });

  describe('2. Invalid Requests & Conflict Handling (400 / 409)', () => {
    it('rejects weak password and invalid CGPA on registration with 400', async () => {
      const res = await callApi('/auth/register', {
        method: 'POST',
        body: {
          email: 'bad-email',
          password: 'short',
          fullName: 'A',
          rollNumber: 'X',
          branch: 'CSE',
          batchYear: 2026,
          cgpa: 12,
        },
      });
      assert.equal(res.status, 400);
      assert.equal(res.payload.error.code, 'VALIDATION_ERROR');
    });

    it('rejects duplicate email with 409 CONFLICT', async () => {
      const res = await callApi('/auth/register', {
        method: 'POST',
        body: {
          email: `auth.student.${RUN_ID}@placementos.test`,
          password: 'Password123',
          fullName: 'Duplicate Email',
          rollNumber: `22UNIQ${RUN_ID}`,
          branch: 'CSE',
          batchYear: 2026,
          cgpa: 8.2,
        },
      });
      assert.equal(res.status, 409);
      assert.equal(res.payload.error.code, 'CONFLICT');
    });

    it('rejects duplicate rollNumber with 409 CONFLICT without leaving orphan User', async () => {
      const dupRollEmail = `auth.dup.roll.${RUN_ID}@placementos.test`;
      const res = await callApi('/auth/register', {
        method: 'POST',
        body: {
          email: dupRollEmail,
          password: 'Password123',
          fullName: 'Duplicate Roll',
          rollNumber: `22AUTH${RUN_ID}`,
          branch: 'CSE',
          batchYear: 2026,
          cgpa: 8.2,
        },
      });
      assert.equal(res.status, 409);
      const orphan = await User.findOne({ email: dupRollEmail }).lean();
      assert.equal(orphan, null);
    });
  });

  describe('3. Unauthorized, Forbidden & Missing Resources (401 / 403 / 404)', () => {
    it('rejects invalid credentials on login with 401', async () => {
      const res = await callApi('/auth/login', {
        method: 'POST',
        body: { email: `auth.admin.${RUN_ID}@placementos.test`, password: 'WrongPassword1' },
      });
      assert.equal(res.status, 401);
      assert.equal(res.payload.error.code, 'INVALID_CREDENTIALS');
    });

    it('rejects student logging in with roleHint=admin (403)', async () => {
      const res = await callApi('/auth/login', {
        method: 'POST',
        body: {
          email: `auth.student.${RUN_ID}@placementos.test`,
          password: 'NewPassword456',
          roleHint: 'admin',
        },
      });
      assert.equal(res.status, 403);
      assert.equal(res.payload.error.code, 'FORBIDDEN');
    });

    it('rejects suspended account login with 403', async () => {
      const res = await callApi('/auth/login', {
        method: 'POST',
        body: {
          email: suspendedUser.email,
          password: 'SuspPass123',
        },
      });
      assert.equal(res.status, 403);
      assert.equal(res.payload.error.code, 'FORBIDDEN');
    });

    it('rejects /auth/refresh without cookie (401) and /auth/me without token (401)', async () => {
      const refreshRes = await callApi('/auth/refresh', { method: 'POST' });
      assert.equal(refreshRes.status, 401);
      assert.equal(refreshRes.payload.error.code, 'REFRESH_TOKEN_MISSING');

      const meRes = await callApi('/auth/me');
      assert.equal(meRes.status, 401);
    });

    it('returns 401 when JWT references a deleted user account and 404 on unknown auth path', async () => {
      const ghostToken = signJwt({ sub: String(deletedUser._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
      await User.deleteOne({ _id: deletedUser._id });

      const meRes = await callApi('/auth/me', { token: ghostToken });
      assert.equal(meRes.status, 401);

      const notFoundRes = await callApi('/auth/does-not-exist');
      assert.equal(notFoundRes.status, 404);
      assert.equal(notFoundRes.payload.error.code, 'NOT_FOUND');
    });
  });

  describe('4. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected during auth operations', async () => {
      await disconnectDB();

      const res = await callApi('/auth/login', {
        method: 'POST',
        body: { email: `auth.admin.${RUN_ID}@placementos.test`, password: 'AdminPass123' },
      });
      assert.equal(res.status, 503);
      assert.equal(res.payload.error.code, 'DATABASE_UNAVAILABLE');

      await connectDB();
    });
  });
});
