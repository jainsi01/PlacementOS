import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { getPermissionsForRole } from '../config/permissions.js';
import { AuditLog, StudentProfile, User } from '../models/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/AppError.js';
import { signJwt, verifyJwt } from '../utils/jwt.js';
import { hashPassword, hashToken, hashesEqual, verifyPassword } from '../utils/password.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function assertAllowedEmailDomain(email) {
  const rawDomains = (env.ALLOWED_EMAIL_DOMAINS || '').trim();
  if (!rawDomains) return;

  const allowed = rawDomains
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  if (!allowed.length) return;
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain || !allowed.includes(domain)) {
    throw new BadRequestError(`Registration is restricted to institutional domains: ${allowed.join(', ')}`);
  }
}

function buildAuthResponse(userDoc, profileDoc, accessToken) {
  return {
    accessToken,
    user: {
      id: String(userDoc._id),
      email: userDoc.email,
      role: userDoc.role,
      permissions: getPermissionsForRole(userDoc.role),
      isActive: userDoc.isActive,
      lastLoginAt: userDoc.lastLoginAt,
    },
    profile: profileDoc
      ? {
          id: String(profileDoc._id),
          fullName: profileDoc.fullName,
          rollNumber: profileDoc.rollNumber,
          branch: profileDoc.branch,
          batchYear: profileDoc.batchYear,
          cgpa: profileDoc.cgpa,
          activeBacklogs: profileDoc.activeBacklogs,
          phone: profileDoc.phone,
          bio: profileDoc.bio,
          skills: profileDoc.skills,
          links: profileDoc.links,
          verificationStatus: profileDoc.verificationStatus,
          placementStatus: profileDoc.placementStatus,
          highestOfferTier: profileDoc.highestOfferTier,
        }
      : null,
  };
}

async function issueSessionTokens(userDoc) {
  const tokenPayload = { sub: String(userDoc._id), role: userDoc.role };
  const accessToken = signJwt(
    { ...tokenPayload, tokenType: 'access', jti: crypto.randomUUID() },
    env.JWT_ACCESS_SECRET,
    env.JWT_ACCESS_EXPIRES_IN
  );
  const refreshToken = signJwt(
    { ...tokenPayload, tokenType: 'refresh', jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    env.JWT_REFRESH_EXPIRES_IN
  );

  userDoc.refreshTokenHash = hashToken(refreshToken);
  userDoc.lastLoginAt = new Date();
  await userDoc.save();

  return { accessToken, refreshToken };
}

export async function registerStudent(payload) {
  assertDbReady();
  assertAllowedEmailDomain(payload.email);

  const [existingEmail, existingRoll] = await Promise.all([
    User.findOne({ email: payload.email }).select('_id').lean(),
    StudentProfile.findOne({ rollNumber: payload.rollNumber }).select('_id').lean(),
  ]);

  if (existingEmail) {
    throw new ConflictError('An account with this email already exists.');
  }
  if (existingRoll) {
    throw new ConflictError('A student profile with this roll number already exists.');
  }

  const passwordHash = await hashPassword(payload.password);

  // Public registration strictly forces role: 'student'
  const userDoc = await User.create({
    email: payload.email,
    passwordHash,
    role: 'student',
    isActive: true,
  });

  let profileDoc;
  try {
    profileDoc = await StudentProfile.create({
      userId: userDoc._id,
      fullName: payload.fullName,
      rollNumber: payload.rollNumber,
      branch: payload.branch,
      batchYear: payload.batchYear,
      cgpa: payload.cgpa,
      activeBacklogs: payload.activeBacklogs ?? 0,
      phone: payload.phone || '',
      skills: payload.skills || [],
      verificationStatus: 'pending',
      placementStatus: 'unplaced',
    });
  } catch (error) {
    await User.deleteOne({ _id: userDoc._id }).catch(() => {});
    throw error;
  }

  const { accessToken, refreshToken } = await issueSessionTokens(userDoc);
  return {
    ...buildAuthResponse(userDoc, profileDoc, accessToken),
    refreshToken,
  };
}

export async function loginUser({ email, password, roleHint }) {
  assertDbReady();

  const userDoc = await User.findOne({ email }).select('+passwordHash +refreshTokenHash');
  if (!userDoc) {
    throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const isValid = await verifyPassword(password, userDoc.passwordHash);
  if (!isValid) {
    throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (!userDoc.isActive) {
    throw new ForbiddenError('Your account has been suspended. Contact the Placement Cell.');
  }

  if (roleHint && userDoc.role !== roleHint) {
    throw new ForbiddenError(`This account does not belong to the ${roleHint} portal.`);
  }

  const profileDoc =
    userDoc.role === 'student'
      ? await StudentProfile.findOne({ userId: userDoc._id }).lean()
      : null;

  const { accessToken, refreshToken } = await issueSessionTokens(userDoc);
  return {
    ...buildAuthResponse(userDoc, profileDoc, accessToken),
    refreshToken,
  };
}

export async function refreshUserSession(incomingRefreshToken) {
  assertDbReady();

  if (!incomingRefreshToken) {
    throw new UnauthorizedError('Refresh token is missing.', 'REFRESH_TOKEN_MISSING');
  }

  const decoded = verifyJwt(incomingRefreshToken, env.JWT_REFRESH_SECRET);
  if (!decoded.sub || (decoded.tokenType && decoded.tokenType !== 'refresh')) {
    throw new UnauthorizedError('Invalid refresh token.', 'INVALID_TOKEN');
  }

  const userDoc = await User.findById(decoded.sub).select('+refreshTokenHash');
  if (!userDoc) {
    throw new UnauthorizedError('Account no longer exists.');
  }
  if (!userDoc.isActive) {
    userDoc.refreshTokenHash = null;
    await userDoc.save();
    throw new ForbiddenError('Your account has been suspended.');
  }

  const incomingHash = hashToken(incomingRefreshToken);
  if (!userDoc.refreshTokenHash || !hashesEqual(incomingHash, userDoc.refreshTokenHash)) {
    // Token reuse or revoked session: invalidate any active refresh token
    userDoc.refreshTokenHash = null;
    await userDoc.save();
    throw new UnauthorizedError('Refresh session is invalid or expired. Please sign in again.', 'REFRESH_TOKEN_REUSED');
  }

  const profileDoc =
    userDoc.role === 'student'
      ? await StudentProfile.findOne({ userId: userDoc._id }).lean()
      : null;

  const { accessToken, refreshToken } = await issueSessionTokens(userDoc);
  return {
    ...buildAuthResponse(userDoc, profileDoc, accessToken),
    refreshToken,
  };
}

export async function logoutUser({ userId, incomingRefreshToken }) {
  assertDbReady();

  let targetUserId = userId;
  if (!targetUserId && incomingRefreshToken) {
    try {
      const decoded = verifyJwt(incomingRefreshToken, env.JWT_REFRESH_SECRET);
      targetUserId = decoded.sub;
    } catch {
      targetUserId = null;
    }
  }

  if (targetUserId) {
    await User.updateOne({ _id: targetUserId }, { $set: { refreshTokenHash: null } });
  }
}

export async function getCurrentUserContext(userId) {
  assertDbReady();

  const userDoc = await User.findById(userId).lean();
  if (!userDoc) {
    throw new NotFoundError('User account not found.');
  }
  if (!userDoc.isActive) {
    throw new ForbiddenError('Account has been suspended.');
  }

  const profileDoc =
    userDoc.role === 'student'
      ? await StudentProfile.findOne({ userId: userDoc._id }).lean()
      : null;

  return {
    user: {
      id: String(userDoc._id),
      email: userDoc.email,
      role: userDoc.role,
      permissions: getPermissionsForRole(userDoc.role),
      isActive: userDoc.isActive,
      lastLoginAt: userDoc.lastLoginAt,
    },
    profile: profileDoc
      ? {
          id: String(profileDoc._id),
          fullName: profileDoc.fullName,
          rollNumber: profileDoc.rollNumber,
          branch: profileDoc.branch,
          batchYear: profileDoc.batchYear,
          cgpa: profileDoc.cgpa,
          activeBacklogs: profileDoc.activeBacklogs,
          phone: profileDoc.phone,
          bio: profileDoc.bio,
          skills: profileDoc.skills,
          links: profileDoc.links,
          verificationStatus: profileDoc.verificationStatus,
          placementStatus: profileDoc.placementStatus,
          highestOfferTier: profileDoc.highestOfferTier,
        }
      : null,
  };
}

export async function changeUserPassword({ userId, currentPassword, newPassword, ipAddress }) {
  assertDbReady();

  const userDoc = await User.findById(userId).select('+passwordHash +refreshTokenHash');
  if (!userDoc) {
    throw new NotFoundError('User account not found.');
  }

  const matches = await verifyPassword(currentPassword, userDoc.passwordHash);
  if (!matches) {
    throw new UnauthorizedError('Current password is incorrect.', 'INVALID_CREDENTIALS');
  }

  userDoc.passwordHash = await hashPassword(newPassword);
  const { accessToken, refreshToken } = await issueSessionTokens(userDoc);

  await AuditLog.create({
    actorId: userDoc._id,
    actorRole: userDoc.role,
    action: 'PASSWORD_CHANGED',
    targetCollection: 'users',
    targetId: String(userDoc._id),
    ipAddress: ipAddress || '',
  });

  return { accessToken, refreshToken };
}
