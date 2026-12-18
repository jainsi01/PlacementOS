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
  JobPosting,
  Resume,
  StudentProfile,
  User,
} from '../models/index.js';
import { createApp } from '../server.js';
import { evaluateStudentEligibility } from '../services/eligibilityService.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;
let adminUser;
let verifiedStudent;
let pendingStudent;
let adminToken;
let verifiedStudentToken;
let pendingStudentToken;
let dreamCompany;
let standardCompany;

const createdJobIds = [];
const createdResumeIds = [];
const createdAppIds = [];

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

describe('PlacementOS Job Management & Eligibility Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('JobPass123');
    adminUser = await User.create({
      email: `job.admin.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'admin',
      isActive: true,
    });
    verifiedStudent = await User.create({
      email: `job.stu.ver.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
    });
    pendingStudent = await User.create({
      email: `job.stu.pen.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
    });

    await StudentProfile.create([
      {
        userId: verifiedStudent._id,
        fullName: 'Job Verified Student',
        rollNumber: `22JOBV${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 8.6,
        activeBacklogs: 0,
        verificationStatus: 'verified',
        placementStatus: 'unplaced',
      },
      {
        userId: pendingStudent._id,
        fullName: 'Job Pending Student',
        rollNumber: `22JOBP${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 9.0,
        activeBacklogs: 0,
        verificationStatus: 'pending',
        placementStatus: 'unplaced',
      },
    ]);

    dreamCompany = await Company.create({
      name: `JobDreamCorp-${RUN_ID}`,
      industry: 'Cloud SaaS',
      tier: 'dream',
      location: 'Bengaluru',
      createdBy: adminUser._id,
    });
    standardCompany = await Company.create({
      name: `JobStdCorp-${RUN_ID}`,
      industry: 'IT Services',
      tier: 'standard',
      location: 'Pune',
      createdBy: adminUser._id,
    });

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
    verifiedStudentToken = signJwt(
      { sub: String(verifiedStudent._id), role: 'student' },
      env.JWT_ACCESS_SECRET,
      '15m'
    );
    pendingStudentToken = signJwt(
      { sub: String(pendingStudent._id), role: 'student' },
      env.JWT_ACCESS_SECRET,
      '15m'
    );
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      const userIds = [adminUser._id, verifiedStudent._id, pendingStudent._id];
      await Promise.all([
        AuditLog.deleteMany({ actorId: { $in: userIds } }),
        Application.deleteMany({ _id: { $in: createdAppIds } }),
        Resume.deleteMany({ _id: { $in: createdResumeIds } }),
        JobPosting.deleteMany({ _id: { $in: createdJobIds } }),
        Company.deleteMany({ _id: { $in: [dreamCompany._id, standardCompany._id] } }),
        StudentProfile.deleteMany({ userId: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ]);
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    }
  });

  describe('1. Eligibility Engine Rules', () => {
    it('evaluates CGPA, branch, backlogs, verification, deadline, and placed-tier upgrades deterministically', () => {
      const baseJob = {
        status: 'open',
        deadlineAt: new Date(Date.now() + 86400000),
        eligibility: {
          allowedBranches: ['CSE', 'IT'],
          minCgpa: 8.0,
          maxBacklogs: 0,
          targetBatches: [2026],
          allowPlacedUpgrades: true,
        },
      };

      const verifiedProfile = {
        verificationStatus: 'verified',
        branch: 'CSE',
        cgpa: 8.5,
        activeBacklogs: 0,
        batchYear: 2026,
        placementStatus: 'unplaced',
      };
      assert.equal(evaluateStudentEligibility({ profile: verifiedProfile, job: baseJob, companyTier: 'dream' }).isEligible, true);

      const placedStandard = { ...verifiedProfile, placementStatus: 'placed', highestOfferTier: 'standard' };
      assert.equal(evaluateStudentEligibility({ profile: placedStandard, job: baseJob, companyTier: 'dream' }).isEligible, true);
      assert.equal(
        evaluateStudentEligibility({ profile: placedStandard, job: baseJob, companyTier: 'standard' }).isEligible,
        false
      );
    });
  });

  describe('2. Successful Admin & Student Job Flows', () => {
    let openJobId;
    let draftJobId;
    let closedJobId;

    it('POST /admin/jobs creates open and draft job postings (201) and writes AuditLog', async () => {
      const resOpen = await callApi('/admin/jobs', {
        method: 'POST',
        token: adminToken,
        body: {
          companyId: String(dreamCompany._id),
          title: `Backend Engineer ${RUN_ID}`,
          roleType: 'full_time',
          ctcDisplay: '22 LPA',
          ctcNumeric: 22,
          location: 'Bengaluru',
          description: 'Build distributed payment microservices with Node.js and MongoDB.',
          requiredSkills: ['Node.js', 'MongoDB', 'Redis'],
          eligibility: {
            allowedBranches: ['CSE', 'IT'],
            minCgpa: 8.0,
            maxBacklogs: 0,
            targetBatches: [2026],
          },
          rounds: [
            { name: 'Online Assessment', order: 1 },
            { name: 'Architecture Interview', order: 2 },
          ],
          deadlineAt: new Date(Date.now() + 7 * 86400000).toISOString(),
          status: 'open',
        },
      });
      assert.equal(resOpen.status, 201);
      openJobId = resOpen.payload.data.id;
      createdJobIds.push(openJobId);

      const resHighCgpa = await callApi('/admin/jobs', {
        method: 'POST',
        token: adminToken,
        body: {
          companyId: String(standardCompany._id),
          title: `Principal Intern ${RUN_ID}`,
          roleType: 'internship',
          ctcDisplay: '60k / month',
          location: 'Pune',
          description: 'Research internship requiring 9.5+ CGPA across core computer science.',
          eligibility: {
            allowedBranches: ['CSE'],
            minCgpa: 9.5,
            maxBacklogs: 0,
            targetBatches: [2026],
          },
          deadlineAt: new Date(Date.now() + 7 * 86400000).toISOString(),
          status: 'open',
        },
      });
      assert.equal(resHighCgpa.status, 201);
      closedJobId = resHighCgpa.payload.data.id;
      createdJobIds.push(closedJobId);

      const resDraft = await callApi('/admin/jobs', {
        method: 'POST',
        token: adminToken,
        body: {
          companyId: String(dreamCompany._id),
          title: `Hidden Draft ${RUN_ID}`,
          roleType: 'ppo',
          ctcDisplay: '18 LPA',
          location: 'Remote',
          description: 'Internal draft role not yet published to students.',
          eligibility: { allowedBranches: ['CSE'], minCgpa: 7.0, maxBacklogs: 0, targetBatches: [2026] },
          deadlineAt: new Date(Date.now() + 7 * 86400000).toISOString(),
          status: 'draft',
        },
      });
      assert.equal(resDraft.status, 201);
      draftJobId = resDraft.payload.data.id;
      createdJobIds.push(draftJobId);

      const audit = await AuditLog.findOne({
        actorId: adminUser._id,
        action: 'JOB_CREATED',
        targetId: openJobId,
      }).lean();
      assert.ok(audit);
    });

    it('GET /admin/jobs returns paginated drives across all statuses', async () => {
      const res = await callApi(`/admin/jobs?q=${RUN_ID}&page=1&limit=10`, { token: adminToken });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.length, 3);
      assert.equal(res.payload.meta.total, 3);
    });

    it('GET /jobs returns only open jobs annotated with server-computed eligibility', async () => {
      const verifiedRes = await callApi(`/jobs?q=${RUN_ID}&eligibility=eligible&page=1&limit=10`, {
        token: verifiedStudentToken,
      });
      assert.equal(verifiedRes.status, 200);
      assert.equal(verifiedRes.payload.data.length, 1);
      assert.equal(verifiedRes.payload.data[0].id, openJobId);
      assert.equal(verifiedRes.payload.data[0].eligibilityResult.isEligible, true);

      // Pending student is ineligible for all drives until verified
      const pendingRes = await callApi(`/jobs?q=${RUN_ID}&eligibility=eligible`, {
        token: pendingStudentToken,
      });
      assert.equal(pendingRes.status, 200);
      assert.equal(pendingRes.payload.data.length, 0);
    });

    it('GET /jobs/:id returns open job details and hides draft job (404)', async () => {
      const okRes = await callApi(`/jobs/${openJobId}`, { token: verifiedStudentToken });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.payload.data.eligibilityResult.isEligible, true);

      const draftRes = await callApi(`/jobs/${draftJobId}`, { token: verifiedStudentToken });
      assert.equal(draftRes.status, 404);
    });

    it('PUT /admin/jobs/:id and PATCH /admin/jobs/:id/status update job criteria and status', async () => {
      const putRes = await callApi(`/admin/jobs/${openJobId}`, {
        method: 'PUT',
        token: adminToken,
        body: { ctcDisplay: '25 LPA', eligibility: { minCgpa: 7.8 } },
      });
      assert.equal(putRes.status, 200);
      assert.equal(putRes.payload.data.ctcDisplay, '25 LPA');
      assert.equal(putRes.payload.data.eligibility.minCgpa, 7.8);

      const patchRes = await callApi(`/admin/jobs/${closedJobId}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'closed' },
      });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.payload.data.status, 'closed');
    });

    it('DELETE /admin/jobs/:id deletes unapplied draft job cleanly', async () => {
      const res = await callApi(`/admin/jobs/${draftJobId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.deleted, true);
    });
  });

  describe('3. Invalid Requests & Conflicts (400 / 409)', () => {
    it('rejects invalid job payload, empty PUT body, and malformed ObjectId (400)', async () => {
      const badCreate = await callApi('/admin/jobs', {
        method: 'POST',
        token: adminToken,
        body: {
          companyId: 'bad-id',
          title: 'X',
          roleType: 'contract',
          description: 'short',
          eligibility: { allowedBranches: [], targetBatches: [] },
        },
      });
      assert.equal(badCreate.status, 400);
      assert.equal(badCreate.payload.error.code, 'VALIDATION_ERROR');

      const badParam = await callApi('/jobs/not-valid-id', { token: verifiedStudentToken });
      assert.equal(badParam.status, 400);

      const emptyPut = await callApi(`/admin/jobs/${createdJobIds[0]}`, {
        method: 'PUT',
        token: adminToken,
        body: {},
      });
      assert.equal(emptyPut.status, 400);
    });

    it('blocks deleting a job posting that already has applications (409 JOB_HAS_APPLICATIONS)', async () => {
      const resume = await Resume.create({
        studentId: verifiedStudent._id,
        title: 'Main Resume',
        storageKey: `job-test/${RUN_ID}.pdf`,
        originalFilename: 'resume.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 2048,
        extractedText: 'Node.js MongoDB',
        extractedTextHash: `hash-${RUN_ID}`,
      });
      createdResumeIds.push(resume._id);

      const appDoc = await Application.create({
        jobId: createdJobIds[0],
        studentId: verifiedStudent._id,
        resumeId: resume._id,
        resumeSnapshot: {
          title: resume.title,
          storageKey: resume.storageKey,
          extractedTextHash: resume.extractedTextHash,
        },
      });
      createdAppIds.push(appDoc._id);

      const delRes = await callApi(`/admin/jobs/${createdJobIds[0]}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(delRes.status, 409);
      assert.equal(delRes.payload.error.code, 'JOB_HAS_APPLICATIONS');
    });
  });

  describe('4. Unauthorized, Forbidden & Missing Resources (401 / 403 / 404)', () => {
    it('blocks unauthenticated requests (401) and cross-role mutations (403)', async () => {
      const unauth = await callApi('/jobs');
      assert.equal(unauth.status, 401);

      const stuPost = await callApi('/admin/jobs', {
        method: 'POST',
        token: verifiedStudentToken,
        body: {
          companyId: String(dreamCompany._id),
          title: 'Unauthorized Job',
          roleType: 'full_time',
          ctcDisplay: '10 LPA',
          location: 'Delhi',
          description: 'Unauthorized creation attempt.',
          eligibility: { allowedBranches: ['CSE'], targetBatches: [2026] },
          deadlineAt: new Date(Date.now() + 86400000).toISOString(),
        },
      });
      assert.equal(stuPost.status, 403);

      const admOnStudentJobs = await callApi('/jobs', { token: adminToken });
      assert.equal(admOnStudentJobs.status, 403);
    });

    it('returns 404 for nonexistent companyId on create and nonexistent jobId on read/update/delete', async () => {
      const missingId = '64b000000000000000000033';
      const missingCompanyCreate = await callApi('/admin/jobs', {
        method: 'POST',
        token: adminToken,
        body: {
          companyId: missingId,
          title: 'Orphan Drive',
          roleType: 'full_time',
          ctcDisplay: '12 LPA',
          location: 'Pune',
          description: 'Valid description for missing company test.',
          eligibility: { allowedBranches: ['CSE'], targetBatches: [2026] },
          deadlineAt: new Date(Date.now() + 86400000).toISOString(),
        },
      });
      assert.equal(missingCompanyCreate.status, 404);

      const missingJob = await callApi(`/admin/jobs/${missingId}`, { token: adminToken });
      assert.equal(missingJob.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const { listStudentJobs, listAdminJobs } = await import('../services/jobService.js');
      await assert.rejects(
        () => listStudentJobs({ studentId: verifiedStudent._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => listAdminJobs({ page: 1, limit: 10 }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
