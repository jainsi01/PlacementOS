import mongoose from 'mongoose';
import { ROLE_PERMISSIONS, getPermissionsForRole } from '../config/permissions.js';
import { AuditLog, User } from '../models/index.js';
import { AppError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

export function getMyPermissions(user) {
  return {
    userId: user.id,
    email: user.email,
    role: user.role,
    permissions: getPermissionsForRole(user.role),
  };
}

export async function getRbacPoliciesSummary() {
  assertDbReady();

  const roleCounts = await User.aggregate([
    {
      $group: {
        _id: { role: '$role', isActive: '$isActive' },
        count: { $sum: 1 },
      },
    },
  ]);

  const countsByRole = {
    student: { active: 0, suspended: 0 },
    admin: { active: 0, suspended: 0 },
  };

  for (const row of roleCounts) {
    const role = row._id?.role;
    if (countsByRole[role]) {
      if (row._id.isActive) countsByRole[role].active = row.count;
      else countsByRole[role].suspended = row.count;
    }
  }

  return {
    roles: Object.entries(ROLE_PERMISSIONS).map(([role, permissions]) => ({
      role,
      permissions,
      counts: countsByRole[role] || { active: 0, suspended: 0 },
    })),
  };
}

export async function listRbacUsers(query) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};
  if (query.role) filter.role = query.role;
  if (query.isActive !== undefined) filter.isActive = query.isActive;
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.email = new RegExp(escaped, 'i');
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('email role isActive lastLoginAt createdAt')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    data: users.map((u) => ({
      id: String(u._id),
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      permissions: getPermissionsForRole(u.role),
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    })),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function updateUserRole({ targetUserId, nextRole, actorId, actorRole, ipAddress }) {
  assertDbReady();

  if (String(targetUserId) === String(actorId) && nextRole !== actorRole) {
    throw new AppError('Administrators cannot change their own role.', 400, 'SELF_ROLE_CHANGE_FORBIDDEN');
  }

  const userDoc = await User.findById(targetUserId);
  if (!userDoc) {
    throw new NotFoundError('User account not found.');
  }

  const previousRole = userDoc.role;
  userDoc.role = nextRole;
  // Invalidate existing refresh session so user re-authenticates with updated role claims
  userDoc.refreshTokenHash = null;
  await userDoc.save();

  await AuditLog.create({
    actorId,
    actorRole,
    action: 'USER_ROLE_UPDATED',
    targetCollection: 'users',
    targetId: String(userDoc._id),
    metadata: { previousRole, nextRole },
    ipAddress: ipAddress || '',
  });

  return {
    id: String(userDoc._id),
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    permissions: getPermissionsForRole(userDoc.role),
  };
}

export async function updateUserAccountStatus({ targetUserId, isActive, actorId, actorRole, ipAddress }) {
  assertDbReady();

  if (String(targetUserId) === String(actorId) && !isActive) {
    throw new AppError('Administrators cannot suspend their own account.', 400, 'SELF_SUSPEND_FORBIDDEN');
  }

  const userDoc = await User.findById(targetUserId);
  if (!userDoc) {
    throw new NotFoundError('User account not found.');
  }

  userDoc.isActive = isActive;
  if (!isActive) {
    userDoc.refreshTokenHash = null;
  }
  await userDoc.save();

  await AuditLog.create({
    actorId,
    actorRole,
    action: 'USER_STATUS_UPDATED',
    targetCollection: 'users',
    targetId: String(userDoc._id),
    metadata: { isActive },
    ipAddress: ipAddress || '',
  });

  return {
    id: String(userDoc._id),
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    permissions: getPermissionsForRole(userDoc.role),
  };
}
