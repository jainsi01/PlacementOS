import { env } from '../config/env.js';
import { getPermissionsForRole } from '../config/permissions.js';
import { StudentProfile, User } from '../models/index.js';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyJwt } from '../utils/jwt.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing or invalid authorization header.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new UnauthorizedError('Authentication token is required.');
  }

  const decoded = verifyJwt(token, env.JWT_ACCESS_SECRET);
  if (!decoded.sub || (decoded.tokenType && decoded.tokenType !== 'access')) {
    throw new UnauthorizedError('Invalid access token.', 'INVALID_TOKEN');
  }

  const user = await User.findById(decoded.sub).select('email role isActive').lean();
  if (!user) {
    throw new UnauthorizedError('Account no longer exists.');
  }
  if (!user.isActive) {
    throw new ForbiddenError('Account has been suspended.');
  }

  req.user = {
    id: String(user._id),
    email: user.email,
    role: user.role,
    permissions: getPermissionsForRole(user.role),
  };

  next();
});

export function authorize(...allowedRoles) {
  return function roleGuard(req, _res, next) {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError('Insufficient permissions for this resource.'));
    }
    return next();
  };
}

export function requirePermission(...requiredPermissions) {
  return function permissionGuard(req, _res, next) {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required.'));
    }
    const userPerms = req.user.permissions || getPermissionsForRole(req.user.role);
    const hasAll = requiredPermissions.every((perm) => userPerms.includes(perm));
    if (!hasAll) {
      return next(new ForbiddenError('Missing required permission for this action.'));
    }
    return next();
  };
}

export function requireOwnership(resolveOwnerId, { allowRoles = ['admin'], notFoundMessage = 'Resource not found.' } = {}) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required.');
    }
    if (allowRoles.includes(req.user.role)) {
      return next();
    }
    const ownerId = await resolveOwnerId(req);
    if (!ownerId) {
      throw new NotFoundError(notFoundMessage);
    }
    if (String(ownerId) !== String(req.user.id)) {
      throw new ForbiddenError('You do not have access to another user’s resource.');
    }
    return next();
  });
}

export const requireVerifiedStudent = asyncHandler(async (req, _res, next) => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required.');
  }
  if (req.user.role !== 'student') {
    throw new ForbiddenError('Only student accounts can access this resource.');
  }
  const profile = await StudentProfile.findOne({ userId: req.user.id }).select('verificationStatus').lean();
  if (!profile) {
    throw new NotFoundError('Student profile not found.');
  }
  if (profile.verificationStatus !== 'verified') {
    throw new ForbiddenError('Your academic profile must be verified by the Placement Cell first.');
  }
  next();
});
