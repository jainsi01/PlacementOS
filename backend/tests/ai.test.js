import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import {
  AiUsageLog,
  Application,
  Company,
  JdMatch,
  JobPosting,
  MockInterviewSession,
  Resume,
  User,
} from '../models/index.js';
import { createApp } from '../server.js';
import {
  DAILY_AI_LIMITS,
  getTodayDateKey,
  setGeminiExecutorForTests,
} from '../services/geminiService.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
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
let openJob;
let draftJob;
let resumeAId;
let resumeA2Id;
let mockSessionId;
let appLinkedId;

function makeSamplePdfBuffer(text = 'Final year CSE student skilled in React Node.js Express MongoDB TypeScript Docker SQL and REST APIs.') {
  const body = `%PDF-1.4
1 0 obj << /Type /Catalog >> endobj
2 0 obj << /Length 120 >> stream
BT
/F1 12 Tf
72 720 Td
(${text}) Tj
ET
endstream
endobj
%%EOF`;
  return Buffer.from(body, 'latin1');
}

function buildMultipartBody({ fieldName = 'resume', filename = 'resume.pdf', mimeType = 'application/pdf', fileBuffer, fields = {} }) {
  const boundary = `----PlacementOSTestBoundary${RUN_ID}`;
  const parts = [];

  for (const [key, val] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`,
        'utf8'
      )
    );
  }

  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
      'utf8'
    )
  );
  parts.push(fileBuffer);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));

  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat(parts),
  };
}

async function callJsonApi(apiPath, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${apiPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json();
  return { status: res.status, payload };
}

describe('PlacementOS AI Services Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('AiPass123');
    [adminUser, studentA, studentB] = await User.create([
      { email: `ai.admin.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'admin', isActive: true },
      { email: `ai.stu.a.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `ai.stu.b.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
    ]);

    company = await Company.create({
      name: `AiCorp-${RUN_ID}`,
      industry: 'AI Platforms',
      tier: 'dream',
      createdBy: adminUser._id,
    });

    [openJob, draftJob] = await JobPosting.create([
      {
        companyId: company._id,
        title: `Full Stack Engineer ${RUN_ID}`,
        roleType: 'full_time',
        ctcDisplay: '18 LPA',
        ctcNumeric: 18,
        location: 'Bengaluru',
        description: 'Build scalable React, Node.js, and MongoDB services.',
        requiredSkills: ['React', 'Node.js', 'MongoDB', 'Kubernetes'],
        eligibility: { allowedBranches: ['CSE'], minCgpa: 7.0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 7 * 86400000),
        status: 'open',
        createdBy: adminUser._id,
      },
      {
        companyId: company._id,
        title: `Draft Role ${RUN_ID}`,
        roleType: 'internship',
        ctcDisplay: '40k/mo',
        location: 'Remote',
        description: 'Draft role.',
        eligibility: { allowedBranches: ['CSE'], minCgpa: 7.0, targetBatches: [2026] },
        deadlineAt: new Date(Date.now() + 7 * 86400000),
        status: 'draft',
        createdBy: adminUser._id,
      },
    ]);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET);
    tokenA = signJwt({ sub: String(studentA._id), role: 'student' }, env.JWT_ACCESS_SECRET);
    tokenB = signJwt({ sub: String(studentB._id), role: 'student' }, env.JWT_ACCESS_SECRET);
  });

  after(async () => {
    setGeminiExecutorForTests(null);
    try {
      const userIds = [adminUser?._id, studentA?._id, studentB?._id].filter(Boolean);
      await Promise.all([
        AiUsageLog.deleteMany({ userId: { $in: userIds } }),
        MockInterviewSession.deleteMany({ studentId: { $in: userIds } }),
        JdMatch.deleteMany({ studentId: { $in: userIds } }),
        Application.deleteMany({ _id: appLinkedId }),
        Resume.deleteMany({ studentId: { $in: userIds } }),
        JobPosting.deleteMany({ _id: { $in: [openJob?._id, draftJob?._id].filter(Boolean) } }),
        Company.deleteMany({ _id: company?._id }),
        User.deleteMany({ _id: { $in: userIds } }),
      ]);

      const uploadsDir = path.resolve(__dirname, '..', 'uploads');
      for (const uid of [studentA?._id, studentB?._id].filter(Boolean)) {
        await fs.rm(path.join(uploadsDir, String(uid)), { recursive: true, force: true });
      }
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDB();
    }
  });

  describe('1. Successful Resume, ATS Analysis, JD Match & Mock Interview Flows', () => {
    it('uploads PDF resumes, lists them, sets default, and downloads with security headers', async () => {
      const mp1 = buildMultipartBody({
        filename: 'sde_resume.pdf',
        fileBuffer: makeSamplePdfBuffer(),
        fields: { title: 'SDE Backend v1' },
      });
      const up1 = await fetch(`${baseUrl}/resumes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': mp1.contentType },
        body: mp1.body,
      });
      const up1Json = await up1.json();
      assert.equal(up1.status, 201);
      assert.equal(up1Json.data.isDefault, true);
      assert.equal(up1Json.data.title, 'SDE Backend v1');
      resumeAId = up1Json.data.id;

      const mp2 = buildMultipartBody({
        filename: 'frontend_resume.pdf',
        fileBuffer: makeSamplePdfBuffer('Built interactive React TypeScript dashboards and Vite microfrontends with accessibility.'),
        fields: { title: 'Frontend v2' },
      });
      const up2 = await fetch(`${baseUrl}/resumes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': mp2.contentType },
        body: mp2.body,
      });
      const up2Json = await up2.json();
      assert.equal(up2.status, 201);
      assert.equal(up2Json.data.isDefault, false);
      resumeA2Id = up2Json.data.id;

      const listRes = await callJsonApi('/resumes?page=1&limit=10', { token: tokenA });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.payload.data.resumes.length, 2);
      assert.equal(listRes.payload.meta.total, 2);

      const defRes = await callJsonApi(`/resumes/${resumeA2Id}/default`, {
        method: 'PATCH',
        token: tokenA,
      });
      assert.equal(defRes.status, 200);
      assert.equal(defRes.payload.data.isDefault, true);

      const dlOwner = await fetch(`${baseUrl}/resumes/${resumeAId}/download`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(dlOwner.status, 200);
      assert.equal(dlOwner.headers.get('content-type'), 'application/pdf');
      assert.equal(dlOwner.headers.get('x-content-type-options'), 'nosniff');
      const dlBytes = Buffer.from(await dlOwner.arrayBuffer());
      assert.equal(dlBytes.subarray(0, 5).toString('ascii'), '%PDF-');

      const dlAdmin = await fetch(`${baseUrl}/resumes/${resumeAId}/download`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(dlAdmin.status, 200);
    });

    it('analyzes resume with XML-delimited prompt, caches result, and supports force refresh', async () => {
      let callCount = 0;
      setGeminiExecutorForTests(async ({ userPrompt }) => {
        callCount += 1;
        assert.ok(userPrompt.includes('<UNTRUSTED_RESUME_TEXT>'));
        assert.ok(userPrompt.includes('</UNTRUSTED_RESUME_TEXT>'));
        return JSON.stringify({
          readinessScore: 86,
          summary: 'Strong full-stack Node.js and React foundation for campus engineering roles.',
          educationFeedback: 'B.Tech CSE background aligns well with software engineering drives.',
          projectsFeedback: 'Projects show REST API and database design; add throughput benchmarks.',
          strengths: ['Clear MERN backend architecture exposure', 'Containerization with Docker'],
          improvements: ['Quantify API latency and throughput gains with metrics'],
          detectedSkills: ['React', 'Node.js', 'MongoDB', 'Docker'],
          missingKeywords: ['Kubernetes', 'CI/CD'],
        });
      });

      const first = await callJsonApi(`/resumes/${resumeAId}/analyze`, {
        method: 'POST',
        token: tokenA,
      });
      assert.equal(first.status, 200);
      assert.equal(first.payload.data.cached, false);
      assert.equal(first.payload.data.resume.aiAnalysis.readinessScore, 86);
      assert.ok(first.payload.data.resume.aiAnalysis.scoreDisclaimer.toLowerCase().includes('not an official employer ats'));
      assert.equal(callCount, 1);

      const cached = await callJsonApi(`/resumes/${resumeAId}/analyze`, {
        method: 'POST',
        token: tokenA,
      });
      assert.equal(cached.status, 200);
      assert.equal(cached.payload.data.cached, true);
      assert.equal(callCount, 1);

      const forced = await callJsonApi(`/resumes/${resumeAId}/analyze?force=true`, {
        method: 'POST',
        token: tokenA,
      });
      assert.equal(forced.status, 200);
      assert.equal(forced.payload.data.cached, false);
      assert.equal(callCount, 2);
    });

    it('matches job description against resume, caches in JdMatch, and tracks AI usage', async () => {
      let matchCalls = 0;
      setGeminiExecutorForTests(async ({ userPrompt }) => {
        matchCalls += 1;
        assert.ok(userPrompt.includes('<UNTRUSTED_RESUME_TEXT>'));
        assert.ok(userPrompt.includes('<UNTRUSTED_JOB_DESCRIPTION>'));
        return JSON.stringify({
          matchScore: 81,
          explanation: 'Strong overlap on React, Node.js, and MongoDB; container orchestration is missing.',
          matchedSkills: ['React', 'Node.js', 'MongoDB'],
          missingSkills: ['Kubernetes'],
          tailoringTips: ['Highlight deployment orchestration or container scaling experience.'],
        });
      });

      const firstMatch = await callJsonApi(`/jobs/${openJob._id}/match`, {
        method: 'POST',
        token: tokenA,
        body: { resumeId: resumeAId },
      });
      assert.equal(firstMatch.status, 200);
      assert.equal(firstMatch.payload.data.cached, false);
      assert.equal(firstMatch.payload.data.match.matchScore, 81);
      assert.equal(matchCalls, 1);

      const cachedMatch = await callJsonApi(`/jobs/${openJob._id}/match`, {
        method: 'POST',
        token: tokenA,
        body: { resumeId: resumeAId },
      });
      assert.equal(cachedMatch.status, 200);
      assert.equal(cachedMatch.payload.data.cached, true);
      assert.equal(matchCalls, 1);

      const usageRes = await callJsonApi('/ai/usage', { token: tokenA });
      assert.equal(usageRes.status, 200);
      assert.equal(usageRes.payload.data.features.resume_analysis.used, 2);
      assert.equal(usageRes.payload.data.features.jd_match.used, 1);
    });

    it('runs full AI mock interview session from start to rubric evaluation', async () => {
      setGeminiExecutorForTests(async ({ userPrompt }) => {
        if (userPrompt.includes('Full Transcript:')) {
          assert.ok(userPrompt.includes('<UNTRUSTED_STUDENT_ANSWER>'));
          return JSON.stringify({
            overallScore: 88,
            technicalScore: 90,
            communicationScore: 86,
            problemSolvingScore: 88,
            feedbackSummary: 'Solid database indexing explanation with clear trade-off awareness.',
            strengths: ['Clear indexing rationale'],
            weaknesses: ['Could mention lock contention edge cases'],
            actionPlan: ['Review isolation levels in PostgreSQL/MongoDB'],
          });
        }
        return JSON.stringify({
          question: 'Explain how database indexes improve read performance and what trade-offs they introduce for writes.',
        });
      });

      const startRes = await callJsonApi('/mock-interviews', {
        method: 'POST',
        token: tokenA,
        body: {
          targetRole: 'Backend Software Engineer',
          interviewType: 'technical',
          difficulty: 'medium',
          linkedJobId: String(openJob._id),
          maxQuestions: 4,
        },
      });
      assert.equal(startRes.status, 201);
      mockSessionId = startRes.payload.data.id;
      assert.equal(startRes.payload.data.messages.length, 1);

      const ans1 = await callJsonApi(`/mock-interviews/${mockSessionId}/message`, {
        method: 'POST',
        token: tokenA,
        body: { content: 'B-Tree indexes reduce lookup complexity to logarithmic time while slowing down insert/update index maintenance.' },
      });
      assert.equal(ans1.status, 200);
      assert.equal(ans1.payload.data.answeredCount, 1);
      assert.equal(ans1.payload.data.messages.length, 3);

      const ans2 = await callJsonApi(`/mock-interviews/${mockSessionId}/message`, {
        method: 'POST',
        token: tokenA,
        body: { content: 'Covering indexes avoid extra table lookups and composite index column ordering matters for prefix queries.' },
      });
      assert.equal(ans2.status, 200);
      assert.equal(ans2.payload.data.answeredCount, 2);

      const completeRes = await callJsonApi(`/mock-interviews/${mockSessionId}/complete`, {
        method: 'POST',
        token: tokenA,
      });
      assert.equal(completeRes.status, 200);
      assert.equal(completeRes.payload.data.status, 'completed');
      assert.equal(completeRes.payload.data.evaluation.overallScore, 88);

      const getRes = await callJsonApi(`/mock-interviews/${mockSessionId}`, { token: tokenA });
      assert.equal(getRes.status, 200);
      assert.equal(getRes.payload.data.status, 'completed');

      const listRes = await callJsonApi('/mock-interviews?status=completed', { token: tokenA });
      assert.equal(listRes.status, 200);
      assert.ok(listRes.payload.data.sessions.some((s) => s.id === mockSessionId));
    });

    it('archives resume if referenced by an application and deletes unreferenced resume', async () => {
      const resumeDoc = await Resume.findById(resumeAId);
      const appDoc = await Application.create({
        jobId: openJob._id,
        studentId: studentA._id,
        resumeId: resumeDoc._id,
        resumeSnapshot: {
          title: resumeDoc.title,
          storageKey: resumeDoc.storageKey,
          extractedTextHash: resumeDoc.extractedTextHash,
        },
        status: 'applied',
      });
      appLinkedId = appDoc._id;

      const archiveRes = await callJsonApi(`/resumes/${resumeAId}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(archiveRes.status, 200);
      assert.equal(archiveRes.payload.data.archived, true);
      assert.equal(archiveRes.payload.data.deleted, false);

      const deleteRes = await callJsonApi(`/resumes/${resumeA2Id}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(deleteRes.status, 200);
      assert.equal(deleteRes.payload.data.deleted, true);
    });
  });

  describe('2. Validation, File Limits, Unprocessable PDF, Quota & Upstream Errors', () => {
    it('rejects non-PDF upload (400), scanned empty-text PDF (422), and oversize PDF (413)', async () => {
      const badMime = buildMultipartBody({
        filename: 'malware.exe',
        mimeType: 'application/octet-stream',
        fileBuffer: Buffer.from('MZfakeexecutable'),
      });
      const resMime = await fetch(`${baseUrl}/resumes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': badMime.contentType },
        body: badMime.body,
      });
      assert.equal(resMime.status, 400);

      const emptyPdf = buildMultipartBody({
        filename: 'scan.pdf',
        fileBuffer: Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\n%%EOF', 'latin1'),
      });
      const resScan = await fetch(`${baseUrl}/resumes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': emptyPdf.contentType },
        body: emptyPdf.body,
      });
      assert.equal(resScan.status, 422);

      const oversized = buildMultipartBody({
        filename: 'huge.pdf',
        fileBuffer: Buffer.concat([makeSamplePdfBuffer(), Buffer.alloc(6 * 1024 * 1024, 0x20)]),
      });
      const resBig = await fetch(`${baseUrl}/resumes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': oversized.contentType },
        body: oversized.body,
      });
      assert.equal(resBig.status, 413);
    });

    it('rejects completing mock interview with < 2 responses (400) and invalid Gemini JSON (502)', async () => {
      setGeminiExecutorForTests(async () => JSON.stringify({ question: 'Tell me about yourself.' }));
      const startShort = await callJsonApi('/mock-interviews', {
        method: 'POST',
        token: tokenA,
        body: { targetRole: 'Frontend Engineer', interviewType: 'behavioral', difficulty: 'easy' },
      });
      assert.equal(startShort.status, 201);
      const shortId = startShort.payload.data.id;

      const earlyComplete = await callJsonApi(`/mock-interviews/${shortId}/complete`, {
        method: 'POST',
        token: tokenA,
      });
      assert.equal(earlyComplete.status, 400);
      assert.equal(earlyComplete.payload.error.code, 'INSUFFICIENT_RESPONSES');

      // Malformed/out-of-schema Gemini output -> 502
      setGeminiExecutorForTests(async () => '{ "invalidField": true }');
      const badAiAns = await callJsonApi(`/mock-interviews/${shortId}/message`, {
        method: 'POST',
        token: tokenA,
        body: { content: 'I led the frontend performance optimization initiative in our team project.' },
      });
      assert.equal(badAiAns.status, 502);
      assert.equal(badAiAns.payload.error.code, 'AI_INVALID_RESPONSE');
    });

    it('returns 503 AI_NOT_CONFIGURED when GEMINI_API_KEY is unset and 429 when daily quota is exhausted', async () => {
      // Clear test executor so real env check executes
      setGeminiExecutorForTests(null);
      if (!env.GEMINI_API_KEY) {
        const noKeyRes = await callJsonApi('/mock-interviews', {
          method: 'POST',
          token: tokenA,
          body: { targetRole: 'SDE I', interviewType: 'technical', difficulty: 'medium' },
        });
        assert.equal(noKeyRes.status, 503);
        assert.equal(noKeyRes.payload.error.code, 'AI_NOT_CONFIGURED');
      }

      setGeminiExecutorForTests(async () => JSON.stringify({ question: 'Mock question' }));
      await AiUsageLog.findOneAndUpdate(
        { userId: studentB._id, feature: 'mock_interview', dateKey: getTodayDateKey() },
        { $set: { count: DAILY_AI_LIMITS.mock_interview } },
        { upsert: true }
      );

      const quotaRes = await callJsonApi('/mock-interviews', {
        method: 'POST',
        token: tokenB,
        body: { targetRole: 'SDE I', interviewType: 'technical', difficulty: 'medium' },
      });
      assert.equal(quotaRes.status, 429);
      assert.equal(quotaRes.payload.error.code, 'AI_QUOTA_EXCEEDED');
    });
  });

  describe('3. Unauthorized, RBAC & Anti-IDOR Enforcement (401 / 403)', () => {
    it('blocks unauthenticated requests, admin role on student AI routes, and cross-student IDOR', async () => {
      const unauthRes = await callJsonApi('/resumes');
      assert.equal(unauthRes.status, 401);

      const adminOnResumes = await callJsonApi('/resumes', { token: adminToken });
      assert.equal(adminOnResumes.status, 403);

      const adminOnMock = await callJsonApi('/mock-interviews', { token: adminToken });
      assert.equal(adminOnMock.status, 403);

      // Restore an unarchived resume for studentA to test IDOR
      const mp = buildMultipartBody({
        filename: 'idor_check.pdf',
        fileBuffer: makeSamplePdfBuffer(),
        fields: { title: 'IDOR Target' },
      });
      const up = await fetch(`${baseUrl}/resumes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': mp.contentType },
        body: mp.body,
      });
      const idorResumeId = (await up.json()).data.id;

      const idorAnalyze = await callJsonApi(`/resumes/${idorResumeId}/analyze`, {
        method: 'POST',
        token: tokenB,
      });
      assert.equal(idorAnalyze.status, 403);

      const idorDownload = await fetch(`${baseUrl}/resumes/${idorResumeId}/download`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(idorDownload.status, 403);

      const idorMatch = await callJsonApi(`/jobs/${openJob._id}/match`, {
        method: 'POST',
        token: tokenB,
        body: { resumeId: idorResumeId },
      });
      assert.equal(idorMatch.status, 403);

      const idorSession = await callJsonApi(`/mock-interviews/${mockSessionId}`, { token: tokenB });
      assert.equal(idorSession.status, 403);
    });
  });

  describe('4. Missing Resources (404)', () => {
    it('returns 404 for nonexistent resumeId, draft/missing jobId, and missing sessionId', async () => {
      const missingId = '64b000000000000000000066';

      const missingResume = await callJsonApi(`/resumes/${missingId}/analyze`, {
        method: 'POST',
        token: tokenA,
      });
      assert.equal(missingResume.status, 404);

      const draftMatch = await callJsonApi(`/jobs/${draftJob._id}/match`, {
        method: 'POST',
        token: tokenA,
        body: { resumeId: missingId },
      });
      assert.equal(draftMatch.status, 404);

      const missingSession = await callJsonApi(`/mock-interviews/${missingId}`, { token: tokenA });
      assert.equal(missingSession.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const { listMyResumes, analyzeResume, matchJobWithResume } = await import(
        '../services/resumeService.js'
      );
      const { startMockInterview, completeMockInterview } = await import(
        '../services/mockInterviewService.js'
      );

      await assert.rejects(
        () => listMyResumes({ studentId: studentA._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => analyzeResume({ studentId: studentA._id, resumeId: resumeAId }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () =>
          matchJobWithResume({
            studentId: studentA._id,
            jobId: String(openJob._id),
            resumeId: resumeAId,
          }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () =>
          startMockInterview({
            studentId: studentA._id,
            payload: { targetRole: 'SDE', interviewType: 'technical', difficulty: 'medium' },
          }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => completeMockInterview({ studentId: studentA._id, sessionId: mockSessionId }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
