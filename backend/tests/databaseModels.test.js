import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { createApp } from '../server.js';
import { signJwt } from '../utils/jwt.js';
import {
  AiUsageLog,
  Application,
  AuditLog,
  Company,
  DsaProblem,
  JdMatch,
  JobPosting,
  MODEL_REGISTRY,
  Resume,
  StudentProfile,
  User,
  UserDsaProgress,
  syncAllModelIndexes,
} from '../models/index.js';

const TEST_RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;
let adminUser;
let studentUser;
let suspendedUser;
let adminToken;
let studentToken;
let suspendedToken;

const createdCleanup = {
  users: [],
  profiles: [],
  resumes: [],
  companies: [],
  jobs: [],
  applications: [],
  jdMatches: [],
  dsaProblems: [],
  userDsaProgress: [],
  aiUsageLogs: [],
  auditActorIds: [],
};

async function requestJson(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json();
  return { status: response.status, payload };
}

describe('PlacementOS Database & Models Module', () => {
  before(async () => {
    await connectDB();
    await syncAllModelIndexes();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}/api/v1`;
        resolve();
      });
    });

    adminUser = await User.create({
      email: `test.admin.${TEST_RUN_ID}@placementos.test`,
      passwordHash: 'hashed_test_secret_admin',
      role: 'admin',
      isActive: true,
    });
    studentUser = await User.create({
      email: `test.student.${TEST_RUN_ID}@placementos.test`,
      passwordHash: 'hashed_test_secret_student',
      role: 'student',
      isActive: true,
    });
    suspendedUser = await User.create({
      email: `test.suspended.${TEST_RUN_ID}@placementos.test`,
      passwordHash: 'hashed_test_secret_suspended',
      role: 'admin',
      isActive: false,
    });

    createdCleanup.users.push(adminUser._id, studentUser._id, suspendedUser._id);
    createdCleanup.auditActorIds.push(adminUser._id);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
    studentToken = signJwt({ sub: String(studentUser._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
    suspendedToken = signJwt({ sub: String(suspendedUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      await Promise.all([
        AuditLog.deleteMany({ actorId: { $in: createdCleanup.auditActorIds } }),
        AiUsageLog.deleteMany({ _id: { $in: createdCleanup.aiUsageLogs } }),
        UserDsaProgress.deleteMany({ _id: { $in: createdCleanup.userDsaProgress } }),
        DsaProblem.deleteMany({ _id: { $in: createdCleanup.dsaProblems } }),
        JdMatch.deleteMany({ _id: { $in: createdCleanup.jdMatches } }),
        Application.deleteMany({ _id: { $in: createdCleanup.applications } }),
        JobPosting.deleteMany({ _id: { $in: createdCleanup.jobs } }),
        Company.deleteMany({ _id: { $in: createdCleanup.companies } }),
        Resume.deleteMany({ _id: { $in: createdCleanup.resumes } }),
        StudentProfile.deleteMany({ _id: { $in: createdCleanup.profiles } }),
        User.deleteMany({ _id: { $in: createdCleanup.users } }),
      ]);
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDB();
    }
  });

  describe('1. Schema Registry, Validation & Unique Indexes', () => {
    it('registers all 19 expected PlacementOS Mongoose models', () => {
      assert.equal(Object.keys(MODEL_REGISTRY).length, 19);
      assert.ok(MODEL_REGISTRY.User);
      assert.ok(MODEL_REGISTRY.StudentProfile);
      assert.ok(MODEL_REGISTRY.Application);
      assert.ok(MODEL_REGISTRY.AuditLog);
    });

    it('hides sensitive User fields (passwordHash, refreshTokenHash) by default', async () => {
      const found = await User.findById(studentUser._id).lean();
      assert.equal(found.passwordHash, undefined);
      assert.equal(found.refreshTokenHash, undefined);
    });

    it('rejects invalid StudentProfile values (CGPA > 10 and negative backlogs)', async () => {
      await assert.rejects(
        () =>
          StudentProfile.create({
            userId: studentUser._id,
            fullName: 'Invalid Student',
            rollNumber: `INV-${TEST_RUN_ID}`,
            branch: 'CSE',
            batchYear: 2026,
            cgpa: 10.8,
            activeBacklogs: -1,
          }),
        (err) => err.name === 'ValidationError'
      );
    });

    it('enforces unique indexes on User.email, StudentProfile.rollNumber, Application, JdMatch, UserDsaProgress, and AiUsageLog', async () => {
      await assert.rejects(
        () =>
          User.create({
            email: studentUser.email.toUpperCase(),
            passwordHash: 'dup',
            role: 'student',
          }),
        (err) => err.code === 11000
      );

      const profile = await StudentProfile.create({
        userId: studentUser._id,
        fullName: 'Test Student',
        rollNumber: `22BCS${TEST_RUN_ID}`,
        branch: 'cse',
        batchYear: 2026,
        cgpa: 8.75,
        activeBacklogs: 0,
      });
      createdCleanup.profiles.push(profile._id);
      assert.equal(profile.branch, 'CSE');

      await assert.rejects(
        () =>
          StudentProfile.create({
            userId: adminUser._id,
            fullName: 'Dup Roll',
            rollNumber: `22bcs${TEST_RUN_ID}`,
            branch: 'CSE',
            batchYear: 2026,
            cgpa: 8.0,
          }),
        (err) => err.code === 11000
      );

      const company = await Company.create({
        name: `TestCorp-${TEST_RUN_ID}`,
        industry: 'SaaS',
        tier: 'dream',
        createdBy: adminUser._id,
      });
      createdCleanup.companies.push(company._id);

      const job = await JobPosting.create({
        companyId: company._id,
        title: 'Backend Engineer',
        roleType: 'full_time',
        ctcDisplay: '18 LPA',
        ctcNumeric: 18,
        location: 'Bengaluru',
        description: 'Build reliable APIs',
        eligibility: { allowedBranches: ['CSE'], minCgpa: 7.5, maxBacklogs: 0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 86400000),
        createdBy: adminUser._id,
      });
      createdCleanup.jobs.push(job._id);

      const resume = await Resume.create({
        studentId: studentUser._id,
        title: 'SDE Resume',
        storageKey: `test/${TEST_RUN_ID}.pdf`,
        originalFilename: 'resume.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        extractedText: 'Node.js MongoDB Express React',
        extractedTextHash: 'hash-123',
      });
      createdCleanup.resumes.push(resume._id);

      const appDoc = await Application.create({
        jobId: job._id,
        studentId: studentUser._id,
        resumeId: resume._id,
        resumeSnapshot: {
          title: resume.title,
          storageKey: resume.storageKey,
          extractedTextHash: resume.extractedTextHash,
        },
        statusHistory: [{ status: 'applied', note: 'Initial', changedBy: studentUser._id }],
      });
      createdCleanup.applications.push(appDoc._id);

      await assert.rejects(
        () =>
          Application.create({
            jobId: job._id,
            studentId: studentUser._id,
            resumeId: resume._id,
            resumeSnapshot: {
              title: resume.title,
              storageKey: resume.storageKey,
              extractedTextHash: resume.extractedTextHash,
            },
          }),
        (err) => err.code === 11000
      );

      const matchDoc = await JdMatch.create({
        studentId: studentUser._id,
        jobId: job._id,
        resumeId: resume._id,
        matchScore: 88,
      });
      createdCleanup.jdMatches.push(matchDoc._id);
      await assert.rejects(
        () =>
          JdMatch.create({
            studentId: studentUser._id,
            jobId: job._id,
            resumeId: resume._id,
            matchScore: 90,
          }),
        (err) => err.code === 11000
      );

      const dsaProblem = await DsaProblem.create({
        title: `Two Sum ${TEST_RUN_ID}`,
        slug: `two-sum-${TEST_RUN_ID}`,
        difficulty: 'easy',
        isSystemCurated: true,
      });
      createdCleanup.dsaProblems.push(dsaProblem._id);

      const dsaProgress = await UserDsaProgress.create({
        studentId: studentUser._id,
        problemId: dsaProblem._id,
        status: 'solved',
      });
      createdCleanup.userDsaProgress.push(dsaProgress._id);
      await assert.rejects(
        () =>
          UserDsaProgress.create({
            studentId: studentUser._id,
            problemId: dsaProblem._id,
            status: 'attempted',
          }),
        (err) => err.code === 11000
      );

      const usage = await AiUsageLog.create({
        userId: studentUser._id,
        feature: 'jd_match',
        dateKey: '2026-12-17',
        count: 1,
      });
      createdCleanup.aiUsageLogs.push(usage._id);
      await assert.rejects(
        () =>
          AiUsageLog.create({
            userId: studentUser._id,
            feature: 'jd_match',
            dateKey: '2026-12-17',
            count: 2,
          }),
        (err) => err.code === 11000
      );
    });
  });

  describe('2. Successful Admin & Health API Requests', () => {
    it('GET /api/v1/health returns 200 with connected Atlas status', async () => {
      const { status, payload } = await requestJson('/health');
      assert.equal(status, 200);
      assert.equal(payload.success, true);
      assert.equal(payload.data.database.status, 'connected');
      assert.equal(payload.data.database.ping, 'ok');
    });

    it('GET /api/v1/admin/database/overview returns paginated models and live stats', async () => {
      const { status, payload } = await requestJson('/admin/database/overview?page=1&limit=5&includeIndexes=true', {
        token: adminToken,
      });
      assert.equal(status, 200);
      assert.equal(payload.success, true);
      assert.equal(payload.data.databaseName, 'placementos');
      assert.equal(payload.data.totalModels, 19);
      assert.equal(payload.data.models.length, 5);
      assert.equal(payload.meta.page, 1);
      assert.equal(payload.meta.limit, 5);
      assert.equal(payload.meta.total, 19);
      assert.ok(Array.isArray(payload.data.models[0].indexes));
    });

    it('GET /api/v1/admin/database/models/Application returns schema fields and unique index', async () => {
      const { status, payload } = await requestJson('/admin/database/models/Application', {
        token: adminToken,
      });
      assert.equal(status, 200);
      assert.equal(payload.data.modelName, 'Application');
      assert.equal(payload.data.collection, 'applications');
      assert.ok(payload.data.fields.some((f) => f.path === 'status'));
      assert.ok(
        payload.data.liveIndexes.some(
          (idx) => idx.unique && idx.key.jobId === 1 && idx.key.studentId === 1
        )
      );
    });

    it('POST /api/v1/admin/database/indexes/sync syncs indexes and logs an AuditLog', async () => {
      const { status, payload } = await requestJson('/admin/database/indexes/sync', {
        method: 'POST',
        token: adminToken,
        body: { modelName: 'User' },
      });
      assert.equal(status, 200);
      assert.equal(payload.data.syncedCount, 1);

      const logsRes = await requestJson('/admin/audit-logs?action=DATABASE_INDEXES_SYNCED&page=1&limit=10', {
        token: adminToken,
      });
      assert.equal(logsRes.status, 200);
      assert.ok(logsRes.payload.data.some((entry) => String(entry.actorId) === String(adminUser._id)));
    });
  });

  describe('3. Invalid Requests (400)', () => {
    it('rejects out-of-range pagination limit on overview', async () => {
      const { status, payload } = await requestJson('/admin/database/overview?limit=500', {
        token: adminToken,
      });
      assert.equal(status, 400);
      assert.equal(payload.error.code, 'VALIDATION_ERROR');
    });

    it('rejects malformed modelName param', async () => {
      const { status, payload } = await requestJson('/admin/database/models/bad-model!', {
        token: adminToken,
      });
      assert.equal(status, 400);
      assert.equal(payload.error.code, 'VALIDATION_ERROR');
    });

    it('rejects invalid sync index payload', async () => {
      const { status, payload } = await requestJson('/admin/database/indexes/sync', {
        method: 'POST',
        token: adminToken,
        body: { modelName: '123Invalid' },
      });
      assert.equal(status, 400);
      assert.equal(payload.error.code, 'VALIDATION_ERROR');
    });
  });

  describe('4. Unauthorized & Forbidden Access (401 / 403)', () => {
    it('rejects missing Authorization header with 401', async () => {
      const { status, payload } = await requestJson('/admin/database/overview');
      assert.equal(status, 401);
      assert.equal(payload.error.code, 'UNAUTHORIZED');
    });

    it('rejects malformed/tampered JWT with 401', async () => {
      const { status, payload } = await requestJson('/admin/database/overview', {
        token: `${adminToken}tampered`,
      });
      assert.equal(status, 401);
      assert.equal(payload.error.code, 'INVALID_TOKEN');
    });

    it('rejects expired JWT with 401 TOKEN_EXPIRED', async () => {
      const expiredToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '-10s');
      const { status, payload } = await requestJson('/admin/database/overview', {
        token: expiredToken,
      });
      assert.equal(status, 401);
      assert.equal(payload.error.code, 'TOKEN_EXPIRED');
    });

    it('blocks student role from admin database routes with 403', async () => {
      const { status, payload } = await requestJson('/admin/database/overview', {
        token: studentToken,
      });
      assert.equal(status, 403);
      assert.equal(payload.error.code, 'FORBIDDEN');
    });

    it('blocks suspended user account with 403', async () => {
      const { status, payload } = await requestJson('/admin/database/overview', {
        token: suspendedToken,
      });
      assert.equal(status, 403);
      assert.equal(payload.error.code, 'FORBIDDEN');
    });
  });

  describe('5. Missing Resources (404)', () => {
    it('returns 404 for unregistered modelName lookup', async () => {
      const { status, payload } = await requestJson('/admin/database/models/UnknownCollection', {
        token: adminToken,
      });
      assert.equal(status, 404);
      assert.equal(payload.error.code, 'NOT_FOUND');
    });

    it('returns 404 when syncing indexes for unregistered modelName', async () => {
      const { status, payload } = await requestJson('/admin/database/indexes/sync', {
        method: 'POST',
        token: adminToken,
        body: { modelName: 'GhostModel' },
      });
      assert.equal(status, 404);
      assert.equal(payload.error.code, 'NOT_FOUND');
    });

    it('returns 404 for unknown API endpoint', async () => {
      const { status, payload } = await requestJson('/admin/database/nonexistent', {
        token: adminToken,
      });
      assert.equal(status, 404);
      assert.equal(payload.error.code, 'NOT_FOUND');
    });
  });

  describe('6. Database Failures (503 / Error Handling)', () => {
    it('returns 503 degraded on /health and 503 DATABASE_UNAVAILABLE on database routes when disconnected', async () => {
      // Simulate lost database connection for failure-path verification
      await disconnectDB();

      const healthRes = await requestJson('/health');
      assert.equal(healthRes.status, 503);
      assert.equal(healthRes.payload.success, false);
      assert.equal(healthRes.payload.data.status, 'degraded');
      assert.equal(healthRes.payload.data.database.ping, 'failed');

      // Also verify service layer guard throws 503 DATABASE_UNAVAILABLE cleanly
      const { getDatabaseOverview } = await import('../services/databaseService.js');
      await assert.rejects(
        () => getDatabaseOverview({ page: 1, limit: 10, includeIndexes: false }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      // Reconnect so after() cleanup runs cleanly on Atlas
      await connectDB();
    });
  });
});
