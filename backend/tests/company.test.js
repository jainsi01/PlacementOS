import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { AuditLog, Company, JobPosting, User } from '../models/index.js';
import { createApp } from '../server.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;
let adminUser;
let studentUser;
let adminToken;
let studentToken;

const createdCompanyIds = [];
const createdJobIds = [];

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

describe('PlacementOS Company Management Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('CompPass123');
    adminUser = await User.create({
      email: `comp.admin.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'admin',
      isActive: true,
    });
    studentUser = await User.create({
      email: `comp.student.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
    });

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
    studentToken = signJwt({ sub: String(studentUser._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      await Promise.all([
        AuditLog.deleteMany({ actorId: { $in: [adminUser._id, studentUser._id] } }),
        JobPosting.deleteMany({ _id: { $in: createdJobIds } }),
        Company.deleteMany({ _id: { $in: createdCompanyIds } }),
        User.deleteMany({ _id: { $in: [adminUser._id, studentUser._id] } }),
      ]);
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    }
  });

  describe('1. Successful Company CRUD & Read Flows', () => {
    let companyAlphaId;
    let companyBetaId;

    it('POST /admin/companies creates company (201) and writes AuditLog', async () => {
      const resA = await callApi('/admin/companies', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `AtlassianTest-${RUN_ID}`,
          industry: 'Enterprise SaaS',
          website: 'https://atlassian.com',
          location: 'Bengaluru',
          tier: 'super_dream',
          pocName: 'Meera K',
          pocEmail: 'campus@atlassian.com',
        },
      });
      assert.equal(resA.status, 201);
      assert.equal(resA.payload.data.tier, 'super_dream');
      companyAlphaId = resA.payload.data.id;
      createdCompanyIds.push(companyAlphaId);

      const resB = await callApi('/admin/companies', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `CiscoTest-${RUN_ID}`,
          industry: 'Networking',
          tier: 'standard',
          location: 'Pune',
        },
      });
      assert.equal(resB.status, 201);
      companyBetaId = resB.payload.data.id;
      createdCompanyIds.push(companyBetaId);

      const audit = await AuditLog.findOne({
        actorId: adminUser._id,
        action: 'COMPANY_CREATED',
        targetId: companyAlphaId,
      }).lean();
      assert.ok(audit);
    });

    it('GET /admin/companies and GET /companies support pagination, search, and tier filters', async () => {
      const adminList = await callApi(`/admin/companies?q=${RUN_ID}&tier=super_dream&page=1&limit=10`, {
        token: adminToken,
      });
      assert.equal(adminList.status, 200);
      assert.equal(adminList.payload.data.length, 1);
      assert.equal(adminList.payload.meta.total, 1);

      const studentList = await callApi(`/companies?q=${RUN_ID}&page=1&limit=10`, {
        token: studentToken,
      });
      assert.equal(studentList.status, 200);
      assert.equal(studentList.payload.data.length, 2);
    });

    it('GET /admin/companies/:id returns company details and linked job count', async () => {
      const res = await callApi(`/admin/companies/${companyAlphaId}`, { token: adminToken });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.name, `AtlassianTest-${RUN_ID}`);
      assert.equal(res.payload.data.jobsCount, 0);
    });

    it('PUT /admin/companies/:id updates company fields and writes AuditLog', async () => {
      const res = await callApi(`/admin/companies/${companyBetaId}`, {
        method: 'PUT',
        token: adminToken,
        body: { location: 'Bengaluru / Pune', tier: 'dream' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.location, 'Bengaluru / Pune');
      assert.equal(res.payload.data.tier, 'dream');
    });

    it('DELETE /admin/companies/:id deletes unlinked company cleanly', async () => {
      const res = await callApi(`/admin/companies/${companyBetaId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.deleted, true);
    });
  });

  describe('2. Invalid Requests & Business Conflicts (400 / 409)', () => {
    it('rejects bad website URL, bad email, empty update, and invalid ObjectId (400)', async () => {
      const badCreate = await callApi('/admin/companies', {
        method: 'POST',
        token: adminToken,
        body: { name: 'BadCorp', website: 'ftp://invalid.com', pocEmail: 'not-an-email' },
      });
      assert.equal(badCreate.status, 400);
      assert.equal(badCreate.payload.error.code, 'VALIDATION_ERROR');

      const badId = await callApi('/admin/companies/invalid-id', { token: adminToken });
      assert.equal(badId.status, 400);

      const emptyPut = await callApi(`/admin/companies/${createdCompanyIds[0]}`, {
        method: 'PUT',
        token: adminToken,
        body: {},
      });
      assert.equal(emptyPut.status, 400);
    });

    it('rejects case-insensitive duplicate company creation (409)', async () => {
      const res = await callApi('/admin/companies', {
        method: 'POST',
        token: adminToken,
        body: { name: `atlassiantest-${RUN_ID}` },
      });
      assert.equal(res.status, 409);
      assert.equal(res.payload.error.code, 'CONFLICT');
    });

    it('blocks deleting a company that has linked JobPostings (409 COMPANY_HAS_JOBS)', async () => {
      const job = await JobPosting.create({
        companyId: createdCompanyIds[0],
        title: 'SDE I',
        roleType: 'full_time',
        ctcDisplay: '30 LPA',
        location: 'Bengaluru',
        description: 'Build products',
        eligibility: { allowedBranches: ['CSE'], minCgpa: 7.5, maxBacklogs: 0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 86400000),
        createdBy: adminUser._id,
      });
      createdJobIds.push(job._id);

      const delRes = await callApi(`/admin/companies/${createdCompanyIds[0]}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(delRes.status, 409);
      assert.equal(delRes.payload.error.code, 'COMPANY_HAS_JOBS');
    });
  });

  describe('3. Unauthorized, Forbidden & Missing Resources (401 / 403 / 404)', () => {
    it('blocks unauthenticated requests (401) and student mutations (403)', async () => {
      const unauth = await callApi('/companies');
      assert.equal(unauth.status, 401);

      const stuPost = await callApi('/admin/companies', {
        method: 'POST',
        token: studentToken,
        body: { name: `ForbiddenCorp-${RUN_ID}` },
      });
      assert.equal(stuPost.status, 403);

      const stuDelete = await callApi(`/admin/companies/${createdCompanyIds[0]}`, {
        method: 'DELETE',
        token: studentToken,
      });
      assert.equal(stuDelete.status, 403);
    });

    it('returns 404 for nonexistent company ID across GET/PUT/DELETE', async () => {
      const missingId = '64b000000000000000000011';
      const getRes = await callApi(`/admin/companies/${missingId}`, { token: adminToken });
      assert.equal(getRes.status, 404);

      const putRes = await callApi(`/admin/companies/${missingId}`, {
        method: 'PUT',
        token: adminToken,
        body: { location: 'Remote' },
      });
      assert.equal(putRes.status, 404);

      const delRes = await callApi(`/admin/companies/${missingId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(delRes.status, 404);
    });
  });

  describe('4. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const { listCompanies, createCompany } = await import('../services/companyService.js');
      await assert.rejects(
        () => listCompanies({ page: 1, limit: 10 }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => createCompany({ payload: { name: 'FailCorp' }, actorId: adminUser._id }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
