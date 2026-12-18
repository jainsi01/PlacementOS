import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { aiRateLimiter } from '../middleware/rateLimiters.js';
import { sanitizeInput } from '../middleware/sanitize.js';
import { StudentProfile, User } from '../models/index.js';
import { createApp } from '../server.js';
import { signJwt } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

const RUN_ID = crypto.randomBytes(4).toString('hex');

let server;
let baseUrl;
let studentUser;
let studentToken;

async function callApi(path, { method = 'GET', token, body, headers: extraHeaders = {} } = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = text;
  }
  return { status: res.status, headers: res.headers, payload };
}

describe('PlacementOS Security Audit Verification', () => {
  before(async () => {
    await connectDB();

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const passHash = await hashPassword('SecPass123');
    studentUser = await User.create({
      email: `sec.stu.${RUN_ID}@placementos.test`,
      passwordHash: passHash,
      role: 'student',
      isActive: true,
    });
    await StudentProfile.create({
      userId: studentUser._id,
      fullName: 'Security Audit Student',
      rollNumber: `22SEC${RUN_ID}`.toUpperCase(),
      branch: 'CSE',
      batchYear: 2026,
      cgpa: 8.5,
      verificationStatus: 'verified',
    });
    studentToken = signJwt(
      { sub: String(studentUser._id), role: 'student', tokenType: 'access' },
      env.JWT_ACCESS_SECRET
    );
  });

  after(async () => {
    try {
      const createdUsers = await User.find({
        email: { $in: [`sec.stu.${RUN_ID}@placementos.test`, `sec.privesc.${RUN_ID}@placementos.test`] },
      }).select('_id');
      const ids = createdUsers.map((u) => u._id);
      await StudentProfile.deleteMany({ userId: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDB();
    }
  });

  it('rejects alg=none forged JWTs and tokenType confusion between access & refresh tokens', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(
      JSON.stringify({ sub: String(studentUser._id), role: 'admin', exp: Math.floor(Date.now() / 1000) + 600 })
    ).toString('base64url');
    const algNoneToken = `${header}.${body}.`;

    const algNoneRes = await callApi('/auth/me', { token: algNoneToken });
    assert.equal(algNoneRes.status, 401);

    // Token signed with access secret claiming tokenType: 'refresh' must be rejected by authenticate
    const wrongTypeAccess = signJwt(
      { sub: String(studentUser._id), role: 'student', tokenType: 'refresh' },
      env.JWT_ACCESS_SECRET
    );
    const wrongAccessRes = await callApi('/auth/me', { token: wrongTypeAccess });
    assert.equal(wrongAccessRes.status, 401);
  });

  it('blocks registration privilege escalation and omits sensitive hash fields from responses', async () => {
    const res = await callApi('/auth/register', {
      method: 'POST',
      body: {
        email: `sec.privesc.${RUN_ID}@placementos.test`,
        password: 'ValidPass123',
        fullName: 'Esc Test',
        rollNumber: `22PRV${RUN_ID}`.toUpperCase(),
        branch: 'CSE',
        batchYear: 2026,
        cgpa: 8.1,
        role: 'admin',
        verificationStatus: 'verified',
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.payload.data.user.role, 'student');
    assert.equal(res.payload.data.profile.verificationStatus, 'pending');
    assert.equal(res.payload.data.user.passwordHash, undefined);
    assert.equal(res.payload.data.user.refreshTokenHash, undefined);
  });

  it('blocks NoSQL operator injection and strips prototype pollution keys cleanly', async () => {
    const loginInj = await callApi('/auth/login', {
      method: 'POST',
      body: {
        email: { $ne: '' },
        password: { $gt: '' },
      },
    });
    assert.equal(loginInj.status, 400);

    // Verify sanitizeInput strips __proto__, constructor, prototype, and $ keys
    const fakeReq = {
      body: JSON.parse('{"$where":"1==1","__proto__":{"polluted":true},"nested.dot":"x","safe":"ok"}'),
      params: {},
      query: {},
    };
    sanitizeInput(fakeReq, {}, () => {});
    assert.equal(Object.prototype.hasOwnProperty.call(fakeReq.body, '$where'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(fakeReq.body, '__proto__'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(fakeReq.body, 'nested.dot'), false);
    assert.equal(fakeReq.body.safe, 'ok');
    assert.equal({}.polluted, undefined);
  });

  it('safely escapes regex metacharacters in search queries without 500 errors', async () => {
    const redosPayload = encodeURIComponent('((((([a-zA-Z]+)*)*)*)*)+$');
    const jobsSearch = await callApi(`/jobs?q=${redosPayload}`, { token: studentToken });
    assert.equal(jobsSearch.status, 200);

    const dsaSearch = await callApi(`/prep/dsa?q=${redosPayload}`, { token: studentToken });
    assert.equal(dsaSearch.status, 200);
  });

  it('enforces auth & AI rate limiters with RateLimit headers and 429 status', async () => {
    const loginAttempt = await callApi('/auth/login', {
      method: 'POST',
      body: { email: `sec.stu.${RUN_ID}@placementos.test`, password: 'WrongPassword99' },
    });
    assert.equal(loginAttempt.status, 401);
    assert.ok(loginAttempt.headers.get('ratelimit-limit'));

    // Verify aiRateLimiter triggers 429 AI_RATE_LIMITED on request #31
    const miniApp = express();
    miniApp.post('/test-ai', (req, _res, next) => {
      req.user = { id: `rate-test-${RUN_ID}` };
      next();
    }, aiRateLimiter, (_req, res) => res.json({ ok: true }));

    let miniServer;
    let miniUrl;
    await new Promise((resolve) => {
      miniServer = miniApp.listen(0, () => {
        miniUrl = `http://127.0.0.1:${miniServer.address().port}/test-ai`;
        resolve();
      });
    });

    try {
      for (let i = 0; i < 30; i += 1) {
        const okRes = await fetch(miniUrl, { method: 'POST' });
        assert.equal(okRes.status, 200);
      }
      const blocked = await fetch(miniUrl, { method: 'POST' });
      const blockedJson = await blocked.json();
      assert.equal(blocked.status, 429);
      assert.equal(blockedJson.error.code, 'AI_RATE_LIMITED');
    } finally {
      await new Promise((resolve) => miniServer.close(resolve));
    }
  });
});
