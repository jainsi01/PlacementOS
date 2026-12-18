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
let adminToken;
let tokenA;
let tokenB;

let company;
let job1;
let job2;
let appA1;
let appA2;
let appWithdrawn;
let resumeA;
let resumeB;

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

describe('PlacementOS Interview Scheduling Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('IntPass123');
    [adminUser, studentA, studentB] = await User.create([
      { email: `int.admin.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'admin', isActive: true },
      { email: `int.stu.a.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `int.stu.b.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
    ]);

    await StudentProfile.create([
      {
        userId: studentA._id,
        fullName: 'Interview Alpha',
        rollNumber: `22INTA${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 8.8,
        verificationStatus: 'verified',
      },
      {
        userId: studentB._id,
        fullName: 'Interview Beta',
        rollNumber: `22INTB${RUN_ID}`.toUpperCase(),
        branch: 'IT',
        batchYear: 2026,
        cgpa: 8.2,
        verificationStatus: 'verified',
      },
    ]);

    company = await Company.create({
      name: `IntCorp-${RUN_ID}`,
      industry: 'SaaS',
      tier: 'dream',
      createdBy: adminUser._id,
    });

    [job1, job2] = await JobPosting.create([
      {
        companyId: company._id,
        title: `SDE I ${RUN_ID}`,
        roleType: 'full_time',
        ctcDisplay: '22 LPA',
        location: 'Bengaluru',
        description: 'Core engineering role.',
        eligibility: { allowedBranches: ['CSE', 'IT'], minCgpa: 7.5, maxBacklogs: 0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 7 * 86400000),
        createdBy: adminUser._id,
      },
      {
        companyId: company._id,
        title: `Data Engineer ${RUN_ID}`,
        roleType: 'full_time',
        ctcDisplay: '20 LPA',
        location: 'Bengaluru',
        description: 'Data pipelines role.',
        eligibility: { allowedBranches: ['CSE', 'IT'], minCgpa: 7.5, maxBacklogs: 0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 7 * 86400000),
        createdBy: adminUser._id,
      },
    ]);

    [resumeA, resumeB] = await Resume.create([
      {
        studentId: studentA._id,
        title: 'Alpha Resume',
        storageKey: `int/${RUN_ID}-a.pdf`,
        originalFilename: 'a.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        extractedText: 'Node.js MongoDB',
        extractedTextHash: `hash-ia-${RUN_ID}`,
      },
      {
        studentId: studentB._id,
        title: 'Beta Resume',
        storageKey: `int/${RUN_ID}-b.pdf`,
        originalFilename: 'b.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        extractedText: 'Java',
        extractedTextHash: `hash-ib-${RUN_ID}`,
      },
    ]);

    [appA1, appA2, appWithdrawn] = await Application.create([
      {
        jobId: job1._id,
        studentId: studentA._id,
        resumeId: resumeA._id,
        resumeSnapshot: { title: 'Alpha Resume', storageKey: 'k1', extractedTextHash: 'h1' },
        status: 'shortlisted',
      },
      {
        jobId: job2._id,
        studentId: studentA._id,
        resumeId: resumeA._id,
        resumeSnapshot: { title: 'Alpha Resume', storageKey: 'k1', extractedTextHash: 'h1' },
        status: 'shortlisted',
      },
      {
        jobId: job1._id,
        studentId: studentB._id,
        resumeId: resumeB._id,
        resumeSnapshot: { title: 'Beta Resume', storageKey: 'k2', extractedTextHash: 'h2' },
        status: 'withdrawn',
      },
    ]);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET, '15m');
    tokenA = signJwt({ sub: String(studentA._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
    tokenB = signJwt({ sub: String(studentB._id), role: 'student' }, env.JWT_ACCESS_SECRET, '15m');
  });

  after(async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        await connectDB();
      }
      const userIds = [adminUser._id, studentA._id, studentB._id];
      const jobIds = [job1._id, job2._id];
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

  describe('1. Successful Scheduling, Rescheduling & Student Agenda Flows', () => {
    let interviewId;
    const slotOneTime = new Date(Date.now() + 2 * 86400000).toISOString();
    const slotRescheduledTime = new Date(Date.now() + 3 * 86400000).toISOString();

    it('POST /admin/interviews schedules interview, advances application, and creates notification + audit log', async () => {
      const res = await callApi('/admin/interviews', {
        method: 'POST',
        token: adminToken,
        body: {
          applicationId: String(appA1._id),
          roundName: 'Technical Architecture Round',
          scheduledAt: slotOneTime,
          durationMinutes: 60,
          mode: 'online',
          locationOrLink: 'https://meet.google.com/placementos-room',
        },
      });
      assert.equal(res.status, 201);
      assert.equal(res.payload.data.status, 'scheduled');
      interviewId = res.payload.data.id;

      const updatedApp = await Application.findById(appA1._id).lean();
      assert.equal(updatedApp.status, 'interview');
      assert.equal(updatedApp.currentRound, 'Technical Architecture Round');

      const notif = await Notification.findOne({
        recipientId: studentA._id,
        type: 'interview_scheduled',
      }).lean();
      assert.ok(notif);

      const audit = await AuditLog.findOne({
        actorId: adminUser._id,
        action: 'INTERVIEW_SCHEDULED',
        targetId: interviewId,
      }).lean();
      assert.ok(audit);
    });

    it('GET /interviews/me, GET /interviews/:id, and PATCH /interviews/:id/notes work for student owner', async () => {
      const listRes = await callApi('/interviews/me?timeframe=upcoming&page=1&limit=10', {
        token: tokenA,
      });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.payload.data.length, 1);
      assert.equal(listRes.payload.data[0].id, interviewId);

      const getRes = await callApi(`/interviews/${interviewId}`, { token: tokenA });
      assert.equal(getRes.status, 200);

      const notesRes = await callApi(`/interviews/${interviewId}/notes`, {
        method: 'PATCH',
        token: tokenA,
        body: { prepNotes: 'Practice consistent hashing and B-tree indexes.' },
      });
      assert.equal(notesRes.status, 200);
      assert.equal(notesRes.payload.data.prepNotes, 'Practice consistent hashing and B-tree indexes.');
    });

    it('GET /admin/interviews and PATCH /admin/interviews/:id list and reschedule interviews cleanly', async () => {
      const adminList = await callApi(`/admin/interviews?jobId=${job1._id}`, { token: adminToken });
      assert.equal(adminList.status, 200);
      assert.equal(adminList.payload.data.length, 1);
      assert.equal(adminList.payload.data[0].student.rollNumber, `22INTA${RUN_ID}`.toUpperCase());

      const reschedRes = await callApi(`/admin/interviews/${interviewId}`, {
        method: 'PATCH',
        token: adminToken,
        body: {
          scheduledAt: slotRescheduledTime,
          locationOrLink: 'https://meet.google.com/updated-room',
        },
      });
      assert.equal(reschedRes.status, 200);
      assert.equal(reschedRes.payload.data.status, 'rescheduled');
    });
  });

  describe('2. Invalid Requests & Overlap Conflicts (400 / 409)', () => {
    it('rejects scheduling in the past, scheduling for withdrawn applications, and bad payloads (400)', async () => {
      const pastRes = await callApi('/admin/interviews', {
        method: 'POST',
        token: adminToken,
        body: {
          applicationId: String(appA2._id),
          roundName: 'Past Round',
          scheduledAt: new Date(Date.now() - 3600000).toISOString(),
          mode: 'online',
          locationOrLink: 'https://meet.google.com/past',
        },
      });
      assert.equal(pastRes.status, 400);

      const withdrawnRes = await callApi('/admin/interviews', {
        method: 'POST',
        token: adminToken,
        body: {
          applicationId: String(appWithdrawn._id),
          roundName: 'Invalid Round',
          scheduledAt: new Date(Date.now() + 86400000).toISOString(),
          mode: 'offline',
          locationOrLink: 'Placement Block Room 204',
        },
      });
      assert.equal(withdrawnRes.status, 400);

      const badParam = await callApi('/interviews/invalid-id', { token: tokenA });
      assert.equal(badParam.status, 400);
    });

    it('detects overlapping interview slots for the same student and returns 409 CONFLICT', async () => {
      const existingList = await callApi('/interviews/me', { token: tokenA });
      const activeTime = existingList.payload.data[0].scheduledAt;

      const overlapRes = await callApi('/admin/interviews', {
        method: 'POST',
        token: adminToken,
        body: {
          applicationId: String(appA2._id),
          roundName: 'Overlapping Data Round',
          scheduledAt: new Date(new Date(activeTime).getTime() + 15 * 60000).toISOString(),
          durationMinutes: 45,
          mode: 'offline',
          locationOrLink: 'Seminar Hall B',
        },
      });
      assert.equal(overlapRes.status, 409);
      assert.equal(overlapRes.payload.error.code, 'CONFLICT');
    });
  });

  describe('3. Unauthorized, Forbidden & Anti-IDOR Enforcement (401 / 403)', () => {
    it('blocks unauthenticated requests (401) and student access to admin interview routes (403)', async () => {
      const unauth = await callApi('/interviews/me');
      assert.equal(unauth.status, 401);

      const stuAdminList = await callApi('/admin/interviews', { token: tokenA });
      assert.equal(stuAdminList.status, 403);

      const stuSchedule = await callApi('/admin/interviews', {
        method: 'POST',
        token: tokenA,
        body: {
          applicationId: String(appA2._id),
          roundName: 'Unauthorized',
          scheduledAt: new Date(Date.now() + 5 * 86400000).toISOString(),
          mode: 'online',
          locationOrLink: 'https://meet.google.com/no',
        },
      });
      assert.equal(stuSchedule.status, 403);
    });

    it('prevents cross-student interview inspection and note modification (403 IDOR)', async () => {
      const listA = await callApi('/interviews/me', { token: tokenA });
      const interviewId = listA.payload.data[0].id;

      const idorGet = await callApi(`/interviews/${interviewId}`, { token: tokenB });
      assert.equal(idorGet.status, 403);

      const idorNotes = await callApi(`/interviews/${interviewId}/notes`, {
        method: 'PATCH',
        token: tokenB,
        body: { prepNotes: 'Tampered' },
      });
      assert.equal(idorNotes.status, 403);
    });
  });

  describe('4. Missing Resources (404)', () => {
    it('returns 404 for nonexistent applicationId or interviewId', async () => {
      const missingId = '64b000000000000000000055';

      const missingApp = await callApi('/admin/interviews', {
        method: 'POST',
        token: adminToken,
        body: {
          applicationId: missingId,
          roundName: 'Ghost Round',
          scheduledAt: new Date(Date.now() + 86400000).toISOString(),
          mode: 'online',
          locationOrLink: 'https://meet.google.com/ghost',
        },
      });
      assert.equal(missingApp.status, 404);

      const missingGet = await callApi(`/interviews/${missingId}`, { token: tokenA });
      assert.equal(missingGet.status, 404);

      const missingPatch = await callApi(`/admin/interviews/${missingId}`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'cancelled' },
      });
      assert.equal(missingPatch.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const { listMyInterviews, listAdminInterviews } = await import('../services/interviewService.js');
      await assert.rejects(
        () => listMyInterviews({ studentId: studentA._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => listAdminInterviews({ page: 1, limit: 10 }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
