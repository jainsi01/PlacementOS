import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import {
  PrepModule,
  Quiz,
  QuizAttempt,
  User,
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
let adminToken;
let tokenA;
let tokenB;

let osModule;
let quantModule;
let publishedQuiz;
let draftQuiz;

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

describe('PlacementOS Preparation Tracker Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('PrepPass123');
    [adminUser, studentA, studentB] = await User.create([
      { email: `prep.admin.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'admin', isActive: true },
      { email: `prep.stu.a.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `prep.stu.b.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
    ]);

    [osModule, quantModule] = await PrepModule.create([
      {
        category: 'os',
        topicName: `OS Kernel Prep ${RUN_ID}`,
        order: 91,
        subtopics: ['Processes & Threads', 'Deadlocks', 'Virtual Memory'],
      },
      {
        category: 'quant',
        topicName: `Quant Sprint Prep ${RUN_ID}`,
        order: 92,
        subtopics: ['Percentages', 'Probability'],
      },
    ]);

    [publishedQuiz, draftQuiz] = await Quiz.create([
      {
        title: `OS Timed Check ${RUN_ID}`,
        category: 'os',
        difficulty: 'medium',
        durationSec: 300,
        isPublished: true,
        questions: [
          {
            prompt: 'Which structure caches virtual-to-physical page translations?',
            options: ['DMA', 'TLB', 'ALU', 'MBR'],
            correctIndex: 1,
            explanation: 'TLB caches page table entries.',
          },
          {
            prompt: 'How many Coffman conditions must hold simultaneously for deadlock?',
            options: ['Two', 'Three', 'Four', 'Five'],
            correctIndex: 2,
            explanation: 'Mutual exclusion, hold and wait, no preemption, circular wait.',
          },
        ],
      },
      {
        title: `Unpublished Draft Quiz ${RUN_ID}`,
        category: 'quant',
        difficulty: 'hard',
        durationSec: 180,
        isPublished: false,
        questions: [
          {
            prompt: '2 + 2 = ?',
            options: ['3', '4'],
            correctIndex: 1,
            explanation: 'Basic arithmetic.',
          },
        ],
      },
    ]);

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET);
    tokenA = signJwt({ sub: String(studentA._id), role: 'student' }, env.JWT_ACCESS_SECRET);
    tokenB = signJwt({ sub: String(studentB._id), role: 'student' }, env.JWT_ACCESS_SECRET);
  });

  after(async () => {
    try {
      const testUserIds = [adminUser?._id, studentA?._id, studentB?._id].filter(Boolean);
      const testModuleIds = [osModule?._id, quantModule?._id].filter(Boolean);
      const testQuizIds = [publishedQuiz?._id, draftQuiz?._id].filter(Boolean);

      await Promise.all([
        UserPrepProgress.deleteMany({
          $or: [{ studentId: { $in: testUserIds } }, { moduleId: { $in: testModuleIds } }],
        }),
        QuizAttempt.deleteMany({
          $or: [{ studentId: { $in: testUserIds } }, { quizId: { $in: testQuizIds } }],
        }),
        PrepModule.deleteMany({ _id: { $in: testModuleIds } }),
        Quiz.deleteMany({ _id: { $in: testQuizIds } }),
        User.deleteMany({ _id: { $in: testUserIds } }),
      ]);
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDB();
    }
  });

  describe('1. Successful Requests', () => {
    it('lists prep modules with summary, group/search filters, and pagination (200)', async () => {
      const res = await callApi(`/prep/modules?q=${encodeURIComponent(RUN_ID)}&page=1&limit=10`, {
        token: tokenA,
      });

      assert.equal(res.status, 200);
      assert.equal(res.payload.success, true);
      assert.ok(res.payload.data.summary.coreCs);
      assert.ok(res.payload.data.summary.aptitude);
      assert.ok(res.payload.data.summary.dsa);
      assert.ok(res.payload.data.summary.quizzes);
      assert.equal(res.payload.data.modules.length, 2);
      assert.equal(res.payload.meta.total, 2);

      const coreOnly = await callApi(
        `/prep/modules?group=core_cs&q=${encodeURIComponent(RUN_ID)}`,
        { token: tokenA }
      );
      assert.equal(coreOnly.status, 200);
      assert.equal(coreOnly.payload.data.modules.length, 1);
      assert.equal(coreOnly.payload.data.modules[0].id, String(osModule._id));
    });

    it('updates module subtopic progress and confidence idempotently (200)', async () => {
      const updateRes = await callApi(`/prep/modules/${osModule._id}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: {
          completedSubtopics: ['Virtual Memory', 'Processes & Threads', 'Virtual Memory'],
          confidenceLevel: 4,
        },
      });

      assert.equal(updateRes.status, 200);
      assert.deepEqual(updateRes.payload.data.completedSubtopics, [
        'Processes & Threads',
        'Virtual Memory',
      ]);
      assert.equal(updateRes.payload.data.completedCount, 2);
      assert.equal(updateRes.payload.data.nextSubtopic, 'Deadlocks');
      assert.equal(updateRes.payload.data.confidenceLevel, 4);
      assert.equal(updateRes.payload.data.completionPercent, 67);
    });

    it('lists published quizzes without leaking answer keys, fetches stripped quiz, and grades attempt server-side', async () => {
      const listRes = await callApi('/prep/quizzes?group=core_cs&limit=50', { token: tokenA });
      assert.equal(listRes.status, 200);
      const quizIds = listRes.payload.data.quizzes.map((q) => q.id);
      assert.equal(quizIds.includes(String(publishedQuiz._id)), true);
      assert.equal(quizIds.includes(String(draftQuiz._id)), false);

      const fetchRes = await callApi(`/prep/quizzes/${publishedQuiz._id}`, { token: tokenA });
      assert.equal(fetchRes.status, 200);
      assert.equal(fetchRes.payload.data.questions.length, 2);
      assert.equal(fetchRes.payload.data.questions[0].correctIndex, undefined);
      assert.equal(fetchRes.payload.data.questions[0].explanation, undefined);

      const attemptRes = await callApi(`/prep/quizzes/${publishedQuiz._id}/attempt`, {
        method: 'POST',
        token: tokenA,
        body: {
          answers: [
            { questionIndex: 0, selectedIndex: 1 }, // correct
            { questionIndex: 1, selectedIndex: 0 }, // incorrect (correct is 2)
          ],
          timeTakenSec: 75,
        },
      });

      assert.equal(attemptRes.status, 201);
      assert.equal(attemptRes.payload.data.score, 1);
      assert.equal(attemptRes.payload.data.totalQuestions, 2);
      assert.equal(attemptRes.payload.data.percentage, 50);
      assert.equal(attemptRes.payload.data.review[0].isCorrect, true);
      assert.equal(attemptRes.payload.data.review[1].isCorrect, false);
      assert.equal(attemptRes.payload.data.review[1].correctIndex, 2);

      const afterListRes = await callApi('/prep/quizzes?group=core_cs&limit=50', { token: tokenA });
      const targetQuiz = afterListRes.payload.data.quizzes.find(
        (q) => q.id === String(publishedQuiz._id)
      );
      assert.equal(targetQuiz.attemptsCount, 1);
      assert.equal(targetQuiz.bestPercentage, 50);
      assert.ok(afterListRes.payload.data.recentAttempts.length >= 1);
    });
  });

  describe('2. Invalid Requests (400)', () => {
    it('rejects unknown subtopics, invalid confidence, and malformed moduleId', async () => {
      const badSubtopic = await callApi(`/prep/modules/${osModule._id}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: {
          completedSubtopics: ['Nonexistent Kernel Topic'],
          confidenceLevel: 3,
        },
      });
      assert.equal(badSubtopic.status, 400);
      assert.equal(badSubtopic.payload.error.code, 'INVALID_SUBTOPIC');

      const badConfidence = await callApi(`/prep/modules/${osModule._id}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: {
          completedSubtopics: ['Deadlocks'],
          confidenceLevel: 9,
        },
      });
      assert.equal(badConfidence.status, 400);

      const badId = await callApi('/prep/modules/not-an-object-id/progress', {
        method: 'PUT',
        token: tokenA,
        body: { completedSubtopics: [] },
      });
      assert.equal(badId.status, 400);
    });

    it('rejects malformed quizId and invalid/duplicate/out-of-bounds quiz answers', async () => {
      const badQuizId = await callApi('/prep/quizzes/bad-id', { token: tokenA });
      assert.equal(badQuizId.status, 400);

      const emptyAns = await callApi(`/prep/quizzes/${publishedQuiz._id}/attempt`, {
        method: 'POST',
        token: tokenA,
        body: { answers: [], timeTakenSec: 10 },
      });
      assert.equal(emptyAns.status, 400);

      const dupAns = await callApi(`/prep/quizzes/${publishedQuiz._id}/attempt`, {
        method: 'POST',
        token: tokenA,
        body: {
          answers: [
            { questionIndex: 0, selectedIndex: 1 },
            { questionIndex: 0, selectedIndex: 2 },
          ],
        },
      });
      assert.equal(dupAns.status, 400);

      const outOfBoundsOption = await callApi(`/prep/quizzes/${publishedQuiz._id}/attempt`, {
        method: 'POST',
        token: tokenA,
        body: {
          answers: [{ questionIndex: 0, selectedIndex: 99 }],
        },
      });
      assert.equal(outOfBoundsOption.status, 400);
    });
  });

  describe('3. Unauthorized, RBAC & Cross-Student Isolation (401 / 403)', () => {
    it('blocks unauthenticated and admin requests to student prep routes', async () => {
      const unauthMod = await callApi('/prep/modules');
      assert.equal(unauthMod.status, 401);

      const unauthQuiz = await callApi('/prep/quizzes');
      assert.equal(unauthQuiz.status, 401);

      const adminMod = await callApi('/prep/modules', { token: adminToken });
      assert.equal(adminMod.status, 403);

      const adminAttempt = await callApi(`/prep/quizzes/${publishedQuiz._id}/attempt`, {
        method: 'POST',
        token: adminToken,
        body: { answers: [{ questionIndex: 0, selectedIndex: 1 }] },
      });
      assert.equal(adminAttempt.status, 403);
    });

    it('keeps student progress and quiz attempt history strictly isolated per student', async () => {
      const listB = await callApi(`/prep/modules?q=${encodeURIComponent(RUN_ID)}`, { token: tokenB });
      assert.equal(listB.status, 200);
      const osForB = listB.payload.data.modules.find((m) => m.id === String(osModule._id));
      assert.equal(osForB.completedCount, 0);
      assert.equal(osForB.confidenceLevel, 3);

      const quizzesB = await callApi('/prep/quizzes?group=core_cs&limit=50', { token: tokenB });
      const quizForB = quizzesB.payload.data.quizzes.find((q) => q.id === String(publishedQuiz._id));
      assert.equal(quizForB.attemptsCount, 0);
      assert.equal(quizForB.bestPercentage, null);
    });
  });

  describe('4. Missing & Unpublished Resources (404)', () => {
    it('returns 404 for nonexistent moduleId/quizId and unpublished draft quizzes', async () => {
      const missingId = '64b000000000000000000088';

      const missingMod = await callApi(`/prep/modules/${missingId}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: { completedSubtopics: [] },
      });
      assert.equal(missingMod.status, 404);

      const missingQuiz = await callApi(`/prep/quizzes/${missingId}`, { token: tokenA });
      assert.equal(missingQuiz.status, 404);

      const unpublishedGet = await callApi(`/prep/quizzes/${draftQuiz._id}`, { token: tokenA });
      assert.equal(unpublishedGet.status, 404);

      const unpublishedAttempt = await callApi(`/prep/quizzes/${draftQuiz._id}/attempt`, {
        method: 'POST',
        token: tokenA,
        body: { answers: [{ questionIndex: 0, selectedIndex: 1 }] },
      });
      assert.equal(unpublishedAttempt.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const {
        listPrepModules,
        updatePrepModuleProgress,
        listQuizzes,
        getQuizForAttempt,
        submitQuizAttempt,
      } = await import('../services/prepService.js');

      await assert.rejects(
        () => listPrepModules({ studentId: studentA._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () =>
          updatePrepModuleProgress({
            studentId: studentA._id,
            moduleId: String(osModule._id),
            payload: { completedSubtopics: [] },
          }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => listQuizzes({ studentId: studentA._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => getQuizForAttempt({ quizId: String(publishedQuiz._id) }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () =>
          submitQuizAttempt({
            studentId: studentA._id,
            quizId: String(publishedQuiz._id),
            payload: { answers: [{ questionIndex: 0, selectedIndex: 1 }], timeTakenSec: 5 },
          }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
