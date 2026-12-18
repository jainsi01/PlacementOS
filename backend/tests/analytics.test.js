import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import {
  Application,
  AuditLog,
  Company,
  DsaProblem,
  InterviewSchedule,
  JobPosting,
  MockInterviewSession,
  Notification,
  PrepModule,
  Quiz,
  QuizAttempt,
  Resume,
  StudentProfile,
  User,
  UserDsaProgress,
  UserPrepProgress,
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
let studentNoProfile;
let adminToken;
let tokenA;
let tokenNoProfile;

let company;
let job;
let resumeA;
let appA;
let interviewA;
let dsaProb;
let prepMod;
let quiz;
let mockSession;
let notificationA;
let auditLog;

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

describe('PlacementOS Analytics Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('AnalyticsPass123');
    [adminUser, studentA, studentB, studentNoProfile] = await User.create([
      { email: `ana.admin.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'admin', isActive: true },
      { email: `ana.stu.a.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `ana.stu.b.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `ana.noprof.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
    ]);

    await StudentProfile.create([
      {
        userId: studentA._id,
        fullName: 'Analytics Alpha',
        rollNumber: `22ANA${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 9.1,
        verificationStatus: 'verified',
        placementStatus: 'placed',
      },
      {
        userId: studentB._id,
        fullName: 'Analytics Beta',
        rollNumber: `22ANB${RUN_ID}`.toUpperCase(),
        branch: 'IT',
        batchYear: 2026,
        cgpa: 8.0,
        verificationStatus: 'pending',
        placementStatus: 'unplaced',
      },
    ]);

    company = await Company.create({
      name: `AnalyticsCorp-${RUN_ID}`,
      industry: 'Cloud SaaS',
      location: 'Bengaluru',
      tier: 'super_dream',
      createdBy: adminUser._id,
    });

    job = await JobPosting.create({
      companyId: company._id,
      title: `Backend Engineer ${RUN_ID}`,
      roleType: 'full_time',
      ctcDisplay: '24 LPA',
      ctcNumeric: 24,
      location: 'Bengaluru',
      description: 'Distributed systems role.',
      eligibility: {
        allowedBranches: ['CSE', 'IT'],
        minCgpa: 7.5,
        maxBacklogs: 0,
        targetBatches: [2026],
        allowPlacedUpgrades: true,
      },
      deadlineAt: new Date(Date.now() + 7 * 86400000),
      status: 'open',
      createdBy: adminUser._id,
    });

    resumeA = await Resume.create({
      studentId: studentA._id,
      title: 'Primary Resume',
      storageKey: `resumes/ana-${RUN_ID}.pdf`,
      originalFilename: 'resume.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 12000,
      extractedText: 'Node.js MongoDB React TypeScript',
      extractedTextHash: `hash-${RUN_ID}`,
      aiAnalysis: {
        atsScore: 88,
        summary: 'Strong backend profile.',
        analyzedAt: new Date(),
      },
      isDefault: true,
    });

    appA = await Application.create({
      jobId: job._id,
      studentId: studentA._id,
      resumeId: resumeA._id,
      resumeSnapshot: {
        title: resumeA.title,
        storageKey: resumeA.storageKey,
        extractedTextHash: resumeA.extractedTextHash,
      },
      status: 'offered',
      currentRound: 'Offer Extended',
    });

    interviewA = await InterviewSchedule.create({
      applicationId: appA._id,
      jobId: job._id,
      studentId: studentA._id,
      roundName: 'HR Discussion',
      scheduledAt: new Date(Date.now() + 2 * 86400000),
      mode: 'online',
      locationOrLink: 'https://meet.google.com/ana-test',
      status: 'scheduled',
      createdBy: adminUser._id,
    });

    dsaProb = await DsaProblem.create({
      title: `Analytics Graph Problem ${RUN_ID}`,
      slug: `analytics-graph-problem-${RUN_ID}`,
      difficulty: 'medium',
      topics: ['Graphs'],
      isSystemCurated: false,
      createdBy: studentA._id,
    });

    await UserDsaProgress.create({
      studentId: studentA._id,
      problemId: dsaProb._id,
      status: 'solved',
      lastPracticedAt: new Date(),
    });

    prepMod = await PrepModule.create({
      category: 'os',
      topicName: `Analytics OS Module ${RUN_ID}`,
      order: 99,
      subtopics: ['Scheduling', 'Deadlocks'],
    });

    await UserPrepProgress.create({
      studentId: studentA._id,
      moduleId: prepMod._id,
      completedSubtopics: ['Scheduling'],
      confidenceLevel: 4,
    });

    quiz = await Quiz.create({
      title: `Analytics Quiz ${RUN_ID}`,
      category: 'os',
      difficulty: 'medium',
      isPublished: true,
      questions: [
        { prompt: 'Q1', options: ['A', 'B'], correctIndex: 0 },
      ],
    });

    await QuizAttempt.create({
      studentId: studentA._id,
      quizId: quiz._id,
      score: 1,
      totalQuestions: 1,
      percentage: 100,
      timeTakenSec: 30,
      answers: [{ questionIndex: 0, selectedIndex: 0, isCorrect: true }],
    });

    mockSession = await MockInterviewSession.create({
      studentId: studentA._id,
      targetRole: 'SDE I',
      interviewType: 'technical',
      status: 'completed',
      evaluation: {
        overallScore: 84,
        technicalScore: 86,
        communicationScore: 82,
        problemSolvingScore: 84,
      },
      completedAt: new Date(),
    });

    notificationA = await Notification.create({
      recipientId: studentA._id,
      type: 'application_update',
      title: `Offer Confirmed ${RUN_ID}`,
      message: 'Congratulations on your offer.',
    });

    auditLog = await AuditLog.create({
      actorId: adminUser._id,
      actorRole: 'admin',
      action: 'application.offer_extended',
      targetCollection: 'applications',
      targetId: String(appA._id),
    });

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET);
    tokenA = signJwt({ sub: String(studentA._id), role: 'student' }, env.JWT_ACCESS_SECRET);
    tokenNoProfile = signJwt({ sub: String(studentNoProfile._id), role: 'student' }, env.JWT_ACCESS_SECRET);
  });

  after(async () => {
    try {
      const userIds = [adminUser?._id, studentA?._id, studentB?._id, studentNoProfile?._id].filter(Boolean);
      await Promise.all([
        AuditLog.deleteMany({ _id: auditLog?._id }),
        Notification.deleteMany({ _id: notificationA?._id }),
        MockInterviewSession.deleteMany({ _id: mockSession?._id }),
        QuizAttempt.deleteMany({ studentId: studentA?._id, quizId: quiz?._id }),
        Quiz.deleteMany({ _id: quiz?._id }),
        UserPrepProgress.deleteMany({ studentId: studentA?._id, moduleId: prepMod?._id }),
        PrepModule.deleteMany({ _id: prepMod?._id }),
        UserDsaProgress.deleteMany({ studentId: studentA?._id, problemId: dsaProb?._id }),
        DsaProblem.deleteMany({ _id: dsaProb?._id }),
        InterviewSchedule.deleteMany({ _id: interviewA?._id }),
        Application.deleteMany({ _id: appA?._id }),
        Resume.deleteMany({ _id: resumeA?._id }),
        JobPosting.deleteMany({ _id: job?._id }),
        Company.deleteMany({ _id: company?._id }),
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

  describe('1. Successful Requests', () => {
    it('returns live student dashboard KPIs, interviews, applications, and notices (200)', async () => {
      const res = await callApi('/analytics/student/dashboard', { token: tokenA });
      assert.equal(res.status, 200);
      assert.equal(res.payload.success, true);
      assert.equal(res.payload.data.profile.fullName, 'Analytics Alpha');
      assert.equal(res.payload.data.applications.offered, 1);
      assert.ok(res.payload.data.upcomingInterviews.length >= 1);
      assert.equal(res.payload.data.prep.latestAtsScore, 88);
      assert.ok(res.payload.data.prep.dsaSolved >= 1);
      assert.ok(res.payload.data.recentNotifications.length >= 1);
    });

    it('returns student detailed progress analytics (200)', async () => {
      const res = await callApi('/analytics/student/progress?days=30', { token: tokenA });
      assert.equal(res.status, 200);
      assert.equal(res.payload.data.windowDays, 30);
      assert.ok(res.payload.data.dsaByTopic.some((t) => t.label === 'Graphs' && t.solved >= 1));
      assert.ok(res.payload.data.quizAccuracyTrend.length >= 1);
      assert.ok(res.payload.data.mockScoreTrend.length >= 1);
      assert.equal(res.payload.data.mockScoreTrend[0].value, 84);
    });

    it('returns admin cohort overview with branch breakdown, CTC stats, and cohort filters (200)', async () => {
      const res = await callApi('/admin/analytics/overview?months=6', { token: adminToken });
      assert.equal(res.status, 200);
      assert.ok(res.payload.data.cohort.totalStudents >= 2);
      assert.ok(res.payload.data.cohort.totalPlaced >= 1);
      assert.ok(res.payload.data.ctcStats.highestCtcLpa >= 24);
      assert.equal(res.payload.data.monthlyOffers.length, 6);
      assert.ok(res.payload.data.branchWise.some((b) => b.label === 'CSE'));
      assert.ok(res.payload.data.topCompanies.length >= 1);
      assert.ok(res.payload.data.recentActivities.length >= 1);

      const cseOnly = await callApi('/admin/analytics/overview?branch=CSE&batchYear=2026', {
        token: adminToken,
      });
      assert.equal(cseOnly.status, 200);
      assert.equal(cseOnly.payload.data.filters.branch, 'CSE');
      assert.equal(cseOnly.payload.data.filters.batchYear, 2026);
      assert.ok(cseOnly.payload.data.branchWise.every((b) => b.label === 'CSE'));
    });
  });

  describe('2. Invalid Requests (400)', () => {
    it('rejects out-of-range days, invalid batchYear, and invalid months query parameters', async () => {
      const badDays = await callApi('/analytics/student/progress?days=2', { token: tokenA });
      assert.equal(badDays.status, 400);

      const badBatch = await callApi('/admin/analytics/overview?batchYear=1995', { token: adminToken });
      assert.equal(badBatch.status, 400);

      const badMonths = await callApi('/admin/analytics/overview?months=0', { token: adminToken });
      assert.equal(badMonths.status, 400);
    });
  });

  describe('3. Unauthorized & RBAC Enforcement (401 / 403)', () => {
    it('rejects unauthenticated requests and cross-role access', async () => {
      const unauthStu = await callApi('/analytics/student/dashboard');
      assert.equal(unauthStu.status, 401);

      const unauthAdm = await callApi('/admin/analytics/overview');
      assert.equal(unauthAdm.status, 401);

      const adminOnStudent = await callApi('/analytics/student/dashboard', { token: adminToken });
      assert.equal(adminOnStudent.status, 403);

      const studentOnAdmin = await callApi('/admin/analytics/overview', { token: tokenA });
      assert.equal(studentOnAdmin.status, 403);
    });
  });

  describe('4. Missing Resources (404)', () => {
    it('returns 404 when student user has no StudentProfile', async () => {
      const dashRes = await callApi('/analytics/student/dashboard', { token: tokenNoProfile });
      assert.equal(dashRes.status, 404);

      const progRes = await callApi('/analytics/student/progress', { token: tokenNoProfile });
      assert.equal(progRes.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const {
        getStudentDashboardAnalytics,
        getStudentProgressAnalytics,
        getAdminAnalyticsOverview,
      } = await import('../services/analyticsService.js');

      await assert.rejects(
        () => getStudentDashboardAnalytics({ studentId: studentA._id }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => getStudentProgressAnalytics({ studentId: studentA._id, query: { days: 90 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => getAdminAnalyticsOverview({ query: { months: 6 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
