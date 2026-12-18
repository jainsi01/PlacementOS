import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { DsaProblem, User, UserDsaProgress } from '../models/index.js';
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

let testCuratedProblem;
let customProblemAId;
let customProblemA2Id;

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

describe('PlacementOS DSA Tracker Module', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('DsaPass123');
    [adminUser, studentA, studentB] = await User.create([
      { email: `dsa.admin.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'admin', isActive: true },
      { email: `dsa.stu.a.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
      { email: `dsa.stu.b.${RUN_ID}@placementos.test`, passwordHash: passHash, role: 'student', isActive: true },
    ]);

    testCuratedProblem = await DsaProblem.create({
      title: `Curated Test Problem ${RUN_ID}`,
      slug: `curated-test-problem-${RUN_ID}`,
      difficulty: 'easy',
      topics: ['Arrays', 'Hash Table'],
      companyTags: ['Google'],
      externalUrl: 'https://leetcode.com/problems/two-sum/',
      isSystemCurated: true,
      createdBy: null,
    });

    adminToken = signJwt({ sub: String(adminUser._id), role: 'admin' }, env.JWT_ACCESS_SECRET);
    tokenA = signJwt({ sub: String(studentA._id), role: 'student' }, env.JWT_ACCESS_SECRET);
    tokenB = signJwt({ sub: String(studentB._id), role: 'student' }, env.JWT_ACCESS_SECRET);
  });

  after(async () => {
    try {
      const problemIdsToDelete = [testCuratedProblem?._id, customProblemAId, customProblemA2Id].filter(Boolean);
      await UserDsaProgress.deleteMany({
        $or: [
          { studentId: { $in: [studentA?._id, studentB?._id].filter(Boolean) } },
          { problemId: { $in: problemIdsToDelete } },
        ],
      });
      await DsaProblem.deleteMany({
        $or: [
          { createdBy: { $in: [studentA?._id, studentB?._id].filter(Boolean) } },
          ...(testCuratedProblem?._id ? [{ _id: testCuratedProblem._id }] : []),
        ],
      });
      await User.deleteMany({
        _id: { $in: [adminUser?._id, studentA?._id, studentB?._id].filter(Boolean) },
      });
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDB();
    }
  });

  describe('1. Successful Requests', () => {
    it('creates a custom DSA problem with initial notes and complexity (201)', async () => {
      const res = await callApi('/prep/dsa', {
        method: 'POST',
        token: tokenA,
        body: {
          title: `Sliding Window Max ${RUN_ID}`,
          difficulty: 'hard',
          topics: ['Sliding Window', 'Monotonic Queue'],
          companyTags: ['Amazon', 'Uber'],
          externalUrl: 'https://leetcode.com/problems/sliding-window-maximum/',
          timeComplexity: 'O(n)',
          notes: 'Maintain decreasing deque of indices.',
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.payload.success, true);
      assert.equal(res.payload.data.isSystemCurated, false);
      assert.equal(res.payload.data.timeComplexity, 'O(n)');
      assert.equal(res.payload.data.notes, 'Maintain decreasing deque of indices.');
      customProblemAId = res.payload.data.id;

      const res2 = await callApi('/prep/dsa', {
        method: 'POST',
        token: tokenA,
        body: {
          title: `Temporary Custom Problem ${RUN_ID}`,
          difficulty: 'medium',
          topics: ['Graphs'],
        },
      });
      assert.equal(res2.status, 201);
      customProblemA2Id = res2.payload.data.id;
    });

    it('updates problem progress idempotently and tracks attempts + summary counts (200)', async () => {
      const attemptRes = await callApi(`/prep/dsa/${testCuratedProblem._id}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: {
          status: 'attempted',
          notes: 'Trying two-pass map first',
        },
      });
      assert.equal(attemptRes.status, 200);
      assert.equal(attemptRes.payload.data.status, 'attempted');
      assert.equal(attemptRes.payload.data.attemptsCount, 1);

      const solvedRes = await callApi(`/prep/dsa/${testCuratedProblem._id}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: {
          status: 'solved',
          timeComplexity: 'O(n)',
          spaceComplexity: 'O(n)',
          notes: 'One-pass hash map optimal solution',
        },
      });
      assert.equal(solvedRes.status, 200);
      assert.equal(solvedRes.payload.data.status, 'solved');
      assert.equal(solvedRes.payload.data.attemptsCount, 2);
      assert.equal(solvedRes.payload.data.spaceComplexity, 'O(n)');
      assert.ok(solvedRes.payload.data.lastPracticedAt);

      const customReviseRes = await callApi(`/prep/dsa/${customProblemAId}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: {
          status: 'revise',
        },
      });
      assert.equal(customReviseRes.status, 200);
      assert.equal(customReviseRes.payload.data.status, 'revise');
    });

    it('lists curated and own custom problems with summary, search, filters, and pagination (200)', async () => {
      const allRes = await callApi('/prep/dsa?page=1&limit=50', { token: tokenA });
      assert.equal(allRes.status, 200);
      assert.ok(allRes.payload.data.summary.totalProblems >= 3);
      assert.ok(allRes.payload.data.summary.solvedCount >= 1);
      assert.ok(allRes.payload.data.summary.solvedTodayCount >= 1);
      assert.ok(allRes.payload.data.summary.reviseCount >= 1);
      assert.ok(allRes.payload.meta.total >= 3);

      const searchRes = await callApi(`/prep/dsa?q=${encodeURIComponent(RUN_ID)}&status=solved`, {
        token: tokenA,
      });
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.payload.data.problems.length, 1);
      assert.equal(searchRes.payload.data.problems[0].id, String(testCuratedProblem._id));

      const diffRes = await callApi(`/prep/dsa?q=${encodeURIComponent(RUN_ID)}&difficulty=hard`, {
        token: tokenA,
      });
      assert.equal(diffRes.status, 200);
      assert.equal(diffRes.payload.data.problems.length, 1);
      assert.equal(diffRes.payload.data.problems[0].id, customProblemAId);
    });

    it('deletes student own custom problem and its progress (200)', async () => {
      const delRes = await callApi(`/prep/dsa/${customProblemA2Id}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.payload.data.deleted, true);

      const deletedDoc = await DsaProblem.findById(customProblemA2Id);
      assert.equal(deletedDoc, null);
    });
  });

  describe('2. Invalid Requests & Conflicts (400 / 409)', () => {
    it('rejects invalid custom problem payload and duplicate title conflict', async () => {
      const invalidPayload = await callApi('/prep/dsa', {
        method: 'POST',
        token: tokenA,
        body: {
          title: 'X',
          difficulty: 'impossible',
          topics: [],
          externalUrl: 'not-a-valid-url',
        },
      });
      assert.equal(invalidPayload.status, 400);

      const dupRes = await callApi('/prep/dsa', {
        method: 'POST',
        token: tokenA,
        body: {
          title: `Sliding Window Max ${RUN_ID}`,
          difficulty: 'hard',
          topics: ['Sliding Window'],
        },
      });
      assert.equal(dupRes.status, 409);
      assert.equal(dupRes.payload.error.code, 'CONFLICT');
    });

    it('rejects malformed problemId and invalid progress status (400)', async () => {
      const badId = await callApi('/prep/dsa/invalid-id/progress', {
        method: 'PUT',
        token: tokenA,
        body: { status: 'solved' },
      });
      assert.equal(badId.status, 400);

      const badStatus = await callApi(`/prep/dsa/${testCuratedProblem._id}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: { status: 'skipped' },
      });
      assert.equal(badStatus.status, 400);
    });
  });

  describe('3. Unauthorized, RBAC & Anti-IDOR (401 / 403)', () => {
    it('blocks unauthenticated and admin access to student DSA tracker', async () => {
      const unauth = await callApi('/prep/dsa');
      assert.equal(unauth.status, 401);

      const adminGet = await callApi('/prep/dsa', { token: adminToken });
      assert.equal(adminGet.status, 403);

      const adminPost = await callApi('/prep/dsa', {
        method: 'POST',
        token: adminToken,
        body: { title: 'Admin Test', difficulty: 'easy', topics: ['Arrays'] },
      });
      assert.equal(adminPost.status, 403);
    });

    it('prevents cross-student access and curated problem deletion (403)', async () => {
      const listB = await callApi(`/prep/dsa?q=${encodeURIComponent(RUN_ID)}`, { token: tokenB });
      assert.equal(listB.status, 200);
      const idsForB = listB.payload.data.problems.map((p) => p.id);
      assert.equal(idsForB.includes(customProblemAId), false);
      assert.equal(idsForB.includes(String(testCuratedProblem._id)), true);

      const idorProgress = await callApi(`/prep/dsa/${customProblemAId}/progress`, {
        method: 'PUT',
        token: tokenB,
        body: { status: 'solved' },
      });
      assert.equal(idorProgress.status, 403);

      const idorDelete = await callApi(`/prep/dsa/${customProblemAId}`, {
        method: 'DELETE',
        token: tokenB,
      });
      assert.equal(idorDelete.status, 403);

      const deleteCurated = await callApi(`/prep/dsa/${testCuratedProblem._id}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(deleteCurated.status, 403);
    });
  });

  describe('4. Missing Resources (404)', () => {
    it('returns 404 for nonexistent problemId on progress update or delete', async () => {
      const missingId = '64b000000000000000000099';

      const missingPut = await callApi(`/prep/dsa/${missingId}/progress`, {
        method: 'PUT',
        token: tokenA,
        body: { status: 'solved' },
      });
      assert.equal(missingPut.status, 404);

      const missingDel = await callApi(`/prep/dsa/${missingId}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(missingDel.status, 404);
    });
  });

  describe('5. Database Failure Handling (503)', () => {
    it('returns 503 DATABASE_UNAVAILABLE when DB is disconnected', async () => {
      await disconnectDB();

      const {
        listDsaProblems,
        createCustomDsaProblem,
        upsertDsaProblemProgress,
        deleteCustomDsaProblem,
      } = await import('../services/dsaService.js');

      await assert.rejects(
        () => listDsaProblems({ studentId: studentA._id, query: { page: 1, limit: 10 } }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () =>
          createCustomDsaProblem({
            studentId: studentA._id,
            payload: { title: 'Offline Problem', difficulty: 'easy', topics: ['Arrays'] },
          }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () =>
          upsertDsaProblemProgress({
            studentId: studentA._id,
            problemId: String(testCuratedProblem._id),
            payload: { status: 'solved' },
          }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );
      await assert.rejects(
        () => deleteCustomDsaProblem({ studentId: studentA._id, problemId: customProblemAId }),
        (err) => err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
      );

      await connectDB();
    });
  });
});
