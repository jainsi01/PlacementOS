import {
  getMyPermissions,
  getRbacPoliciesSummary,
  listRbacUsers,
  updateUserAccountStatus,
  updateUserRole,
} from '../services/rbacService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMyPermissionsHandler = asyncHandler(async (req, res) => {
  const data = getMyPermissions(req.user);
  res.status(200).json({ success: true, data });
});

export const getRbacPoliciesHandler = asyncHandler(async (_req, res) => {
  const data = await getRbacPoliciesSummary();
  res.status(200).json({ success: true, data });
});

export const listRbacUsersHandler = asyncHandler(async (req, res) => {
  const result = await listRbacUsers(req.validated.query);
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const updateUserRoleHandler = asyncHandler(async (req, res) => {
  const data = await updateUserRole({
    targetUserId: req.validated.params.id,
    nextRole: req.validated.body.role,
    actorId: req.user.id,
    actorRole: req.user.role,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});

export const updateUserStatusHandler = asyncHandler(async (req, res) => {
  const data = await updateUserAccountStatus({
    targetUserId: req.validated.params.id,
    isActive: req.validated.body.isActive,
    actorId: req.user.id,
    actorRole: req.user.role,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});
