import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import {
  Application,
  AuditLog,
  Company,
  InterviewSchedule,
  JobPosting,
  Notification,
  Resume,
  StudentProfile,
  User,
} from '../models/index.js';
import { createApp } from '../server.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;
let adminUser;
let studentA;
let studentB;
let ineligibleStudent;
let adminToken;
let tokenA;
let tokenB;
let tokenIneligible;

let company;
let openJob;
let secondOpenJob;
let resumeA;
let resumeB;
let resumeIneligible;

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

describe('PlacementOS Application Tracker Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('AppPass123');
    [adminUser, studentA, studentB, ineligibleStudent] = await User.create([
      { email: `app.admin.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'admin', isActive: true },
      { email: `app.stu.a.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `app.stu.b.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `app.stu.inelig.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
    ]);

    await StudentProfile.create([
      {
        userId: studentA._id,
        fullName: 'Applicant Alpha',
        rollNumber: `22APPA${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 8.9,
        activeBacklogs: 0,
        verificationStatus: 'verified',
      },
      {
        userId: studentB._id,
        fullName: 'Applicant Beta',
        rollNumber: `22APPB${RUN_ID}`.toUpperCase(),
        branch: 'IT',
        batchYear: 2026,
        cgpa: 8.3,
        activeBacklogs: 0,
        verificationStatus: 'verified',
      },
      {
        userId: ineligibleStudent._id,
        fullName: 'Applicant LowCgpa',
        rollNumber: `22APPI${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 6.1,
        activeBacklogs: 0,
        verificationStatus: 'verified',
      },
    ]);

    company = await Company.create({
      name: `AppCorp-${RUN_ID}`,
      industry: 'Fintech',
      tier: 'dream',
      location: 'Bengaluru',
      createdBy: adminUser._id,
    });

    [openJob, secondOpenJob] = await JobPosting.create([
      {
        companyId: company._id,
        title: `Payments Engineer ${RUN_ID}`,
        roleType: 'full_time',
        ctcDisplay: '22 LPA',
        ctcNumeric: 22,
        location: 'Bengaluru',
        description: 'Build reliable high-throughput payment APIs.',
        eligibility: { allowedBranches: ['CSE', 'IT'], minCgpa: 7.5, maxBacklogs: 0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 7 * 86400000),
        status: 'open',
        createdBy: adminUser._id,
      },
      {
        companyId: company._id,
        title: `Platform SRE ${RUN_ID}`,
        roleType: 'full_time',
        ctcDisplay: '20 LPA',
        ctcNumeric: 20,
        location: 'Bengaluru',
        description: 'Site reliability engineering for cloud infrastructure.',
        eligibility: { allowedBranches: ['CSE', 'IT'], minCgpa: 7.5, maxBacklogs: 0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 7 * 86400000),
        status: 'open',
        createdBy: adminUser._id,
      },
    ]);

    [resumeA, resumeB, resumeIneligible] = await Resume.create([
      {
        studentId: studentA._id,
        title: 'Alpha SDE Resume',
        storageKey: `app/${RUN_ID}-a.pdf`,
        originalFilename: 'alpha.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        extractedText: 'Node.js MongoDB',
        extractedTextHash: `hash-a-${RUN_ID}`,
      },
      {
        studentId: studentB._id,
        title: 'Beta Backend Resume',
        storageKey: `app/${RUN_ID}-b.pdf`,
        originalFilename: 'beta.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        extractedText: 'Java Spring Boot',
        extractedTextHash: `hash-b-${RUN_ID}`,
      },
      {
        studentId: ineligibleStudent._id,
        title: 'LowCgpa Resume',
        storageKey: `app/${RUN_ID}-i.pdf`,
        originalFilename: 'inelig.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        extractedText: 'Python',
        extractedTextHash: `hash-i-${RUN_ID}`,
      },
    ]);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
    tokenA = signJwt({ sub: String(studentA._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
    tokenB = signJwt({ sub: String(studentB._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
    tokenIneligible = signJwt({ sub: String(ineligibleStudent._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      const userIds = [adminUser._id, studentA._id, studentB._id, ineligibleStudent._id];
      const jobIds = [openJob._id, secondOpenJob._id];
      await Promise.all([
        AuditLog.deleteMany({ actorId: { $in: userIds } }),
        Notification.deleteMany({ recipientId: { $in: userIds } }),
        InterviewSchedule.deleteMany({ jobId: { $in: jobIds } }),
        Application.deleteMany({ jobId: { $in: jobIds } }),
        Resume.deleteMany({ studentId: { $in: userIds } }),
        JobPosting.deleteMany({ _id: { $in: jobIds } }),
        Company.deleteMany({ _id: company._id }),
        StudentProfile.deleteMany({ userId: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ]);
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    }
  });

  describe('1. Successful Student & Admin Application Lifecycle', () => {
    let appAId;
    let appBId;
    let appWithdrawId;

    it('POST /applications submits application with immutable resumeSnapshot and notification', async () => {
      const resA = await callApi('/applications', {
        method: 'POST',
        token: tokenA,
        body: { jobId: String(openJob._id), resumeId: String(resumeA._id) },
      });
      assert.equal(resA.status, 201);
      assert.equal(resA.payload.data.status, 'applied');
      assert.equal(resA.payload.data.resumeSnapshot.title, 'Alpha SDE Resume');
      appAId = resA.payload.data.id;

      const resB = await callApi('/applications', {
        method: 'POST',
        token: tokenB,
        body: { jobId: String(openJob._id), resumeId: String(resumeB._id) },
      });
      assert.equal(resB.status, 201);
      appBId = resB.payload.data.id;

      const resA2 = await callApi('/applications', {
        method: 'POST',
        token: tokenA,
        body: { jobId: String(secondOpenJob._id), resumeId: String(resumeA._id) },
      });
      assert.equal(resA2.status, 201);
      appWithdrawId = resA2.payload.data.id;
    });

    it('GET /applications/me and GET /applications/:id return own applications + notes update works', async () => {
      await InterviewSchedule.create({
        applicationId: appAId,
        jobId: openJob._id,
        studentId: studentA._id,
        roundName: 'Technical Round 1',
        scheduledAt: new Date(Date.now() + 86400000),
        mode: 'online',
        locationOrLink: 'https://meet.google.com/test',
        createdBy: adminUser._id,
      });

      const listRes = await callApi('/applications/me?page=1&limit=10', { token: tokenA });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.payload.data.length, 2);
      const firstJobApp = listRes.payload.data.find((a) => a.id === appAId);
      assert.ok(firstJobApp.nextInterviewAt);

      const notesRes = await callApi(`/applications/${appAId}/notes`, {
        method: 'PATCH',
        token: tokenA,
        body: { notes: 'Revise Redis idempotency keys.' },
      });
      assert.equal(notesRes.status, 200);
      assert.equal(notesRes.payload.data.notes, 'Revise Redis idempotency keys.');

      const detailRes = await callApi(`/applications/${appAId}`, { token: tokenA });
      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.payload.data.notes, 'Revise Redis idempotency keys.');
    });

    it('GET /admin/jobs/:jobId/applicants returns filtered & paginated applicants', async () => {
      const res = await callApi(`/admin/jobs/${openJob._id}/applicants?branch=CSE&minCgpa=8.5`, {
        token: adminToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.length, 1);
      assert.equal(res.payload.data[0].student.rollNumber, `22APPA${RUN_ID}`.toUpperCase());
    });

    it('PATCH /admin/applications/bulk-status & /:id/status update statuses, placement tier, and cancel rejected interviews', async () => {
      const bulkOffer = await callApi('/admin/applications/bulk-status', {
        method: 'PATCH',
        token: adminToken,
        body: {
          applicationIds: [appAId],
          status: 'offered',
          currentRound: 'Offer Issued',
          note: 'Final selection confirmed',
        },
      });
      assert.equal(bulkOffer.status, 200);
      assert.equal(bulkOffer.payload.data.updatedCount, 1);

      const updatedProfile = await StudentProfile.findOne({ userId: studentA._id }).lean();
      assert.equal(updatedProfile.placementStatus, 'placed');
      assert.equal(updatedProfile.highestOfferTier, 'dream');

      await InterviewSchedule.create({
        applicationId: appBId,
        jobId: openJob._id,
        studentId: studentB._id,
        roundName: 'Screening Round',
        scheduledAt: new Date(Date.now() + 86400000),
        mode: 'online',
        locationOrLink: 'https://meet.google.com/beta',
        createdBy: adminUser._id,
      });

      const rejectRes = await callApi(`/admin/applications/${appBId}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'rejected', note: 'Did not clear screening' },
      });
      assert.equal(rejectRes.status, 200);
      assert.equal(rejectRes.payload.data.status, 'rejected');

      const cancelledInterview = await InterviewSchedule.findOne({ applicationId: appBId }).lean();
      assert.equal(cancelledInterview.status, 'cancelled');
    });

    it('PATCH /applications/:id/withdraw withdraws active application cleanly', async () => {
      const withdrawRes = await callApi(`/applications/${appWithdrawId}/withdraw`, {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(withdrawRes.status, 200);
      assert.equal(withdrawRes.payload.data.status, 'withdrawn');
    });
  });

  describe('2. Invalid Requests & Conflicts (400 / 409)', () => {
    it('rejects duplicate application (409 Conflict)', async () => {
      const dupRes = await callApi('/applications', {
        method: 'POST',
        token: tokenA,
        body: { jobId: String(openJob._id), resumeId: String(resumeA._id) },
      });
      assert.equal(dupRes.status, 409);
      assert.equal(dupRes.payload.error.code, 'CONFLICT');
    });

    it('rejects invalid ObjectIds, bad status transitions, and malformed bulk payloads (400)', async () => {
      const badApply = await callApi('/applications', {
        method: 'POST',
        token: tokenA,
        body: { jobId: 'bad', resumeId: 'bad' },
      });
      assert.equal(badApply.status, 400);

      const badBulk = await callApi('/admin/applications/bulk-status', {
        method: 'PATCH',
        token: adminToken,
        body: { applicationIds: [], status: 'shortlisted' },
      });
      assert.equal(badBulk.status, 400);

      // Cannot withdraw an application already offered
      const myApps = await callApi('/applications/me', { token: tokenA });
      const offeredApp = myApps.payload.data.find((a) => a.status === 'offered');
      const badWithdraw = await callApi(`/applications/${offeredApp.id}/withdraw`, {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(badWithdraw.status, 400);

      // Admin cannot advance a withdrawn application
      const withdrawnApp = myApps.payload.data.find((a) => a.status === 'withdrawn');
      const badAdvance = await callApi(`/admin/applications/${withdrawnApp.id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'shortlisted' },
      });
      assert.equal(badAdvance.status, 400);
    });
  });

  describe('3. Unauthorized, Forbidden & Anti-IDOR Enforcement (401 / 403)', () => {
    it('blocks unauthenticated access (401) and ineligible application (403)', async () => {
      const unauth = await callApi('/applications/me');
      assert.equal(unauth.status, 401);

      const ineligRes = await callApi('/applications', {
        method: 'POST',
        token: tokenIneligible,
        body: { jobId: String(openJob._id), resumeId: String(resumeIneligible._id) },
      });
      assert.equal(ineligRes.status, 403);
    });

    it('blocks applying with another student’s resume and cross-student application access (403 IDOR)', async () => {
      const stolenResume = await callApi('/applications', {
        method: 'POST',
        token: tokenB,
        body: { jobId: String(secondOpenJob._id), resumeId: String(resumeA._id) },
      });
      assert.equal(stolenResume.status, 403);

      const appsA = await callApi('/applications/me', { token: tokenA });
      const appAId = appsA.payload.data[0].id;

      const idorRead = await callApi(`/applications/${appAId}`, { token: tokenB });
      assert.equal(idorRead.status, 403);

      const idorNotes = await callApi(`/applications/${appAId}/notes`, {
        method: 'PATCH',
        token: tokenB,
        body: { notes: 'Tampered' },
      });
      assert.equal(idorNotes.status, 403);

      const stuOnAdmin = await callApi(`/admin/jobs/${openJob._id}/applicants`, { token: tokenA });
      assert.equal(stuOnAdmin.status, 403);
    });
  });

  describe('4. Missing Resources (404)', () => {
    it('returns 404 for nonexistent jobId, resumeId, or applicationId', async () => {
      const missingId = '64b000000000000000000044';

      const missingJobApply = await callApi('/applications', {
        method: 'POST',
        token: tokenA,
        body: { jobId: missingId, resumeId: String(resumeA._id) },
      });
      assert.equal(missingJobApply.status, 404);

      const missingAppGet = await callApi(`/applications/${missingId}`, { token: tokenA });
      assert.equal(missingAppGet.status, 404);

      const missingApplicants = await callApi(`/admin/jobs/${missingId}/applicants`, { token: adminToken });
      assert.equal(missingApplicants.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const { listMyApplications, listJobApplicants } = await import('../services/applicationService.js');
      await assert.rejects(
        () => listMyApplications({ studentId: studentA._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => listJobApplicants({ jobId: openJob._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
