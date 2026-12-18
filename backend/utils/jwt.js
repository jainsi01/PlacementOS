import crypto from 'node:crypto';
import { UnauthorizedError } from './AppError.js';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function parseDurationSec(expiresIn) {
  if (typeof expiresIn === 'number') return expiresIn;
  const match = String(expiresIn).match(/^(-?\d+)([smhd])$/);
  if (!match) return 900;
  const val = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return val * multipliers[unit];
}

export function signJwt(payload, secret, expiresIn = '15m') {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + parseDurationSec(expiresIn);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: nowSec, exp }));
  const signingInput = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${signingInput}.${sig}`;
}

export function verifyJwt(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) {
    throw new UnauthorizedError('Invalid authentication token.', 'INVALID_TOKEN');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new UnauthorizedError('Invalid authentication token.', 'INVALID_TOKEN');
  }

  let header;
  let decoded;
  try {
    header = JSON.parse(base64UrlDecode(headerB64));
    decoded = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    throw new UnauthorizedError('Invalid authentication token.', 'INVALID_TOKEN');
  }

  if (header?.alg !== 'HS256' || header?.typ !== 'JWT') {
    throw new UnauthorizedError('Unsupported token header algorithm.', 'INVALID_TOKEN');
  }

  if (typeof decoded.exp === 'number' && decoded.exp < Math.floor(Date.now() / 1000)) {
    throw new UnauthorizedError('Access token has expired.', 'TOKEN_EXPIRED');
  }

  return decoded;
}
