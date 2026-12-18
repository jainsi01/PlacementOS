import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getMyPermissionsHandler,
  getRbacPoliciesHandler,
  listRbacUsersHandler,
  updateUserRoleHandler,
  updateUserStatusHandler,
} from '../controllers/rbacController.js';
import { authenticate, authorize, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  listRbacUsersQuerySchema,
  rbacUserIdParamSchema,
  updateUserRoleBodySchema,
  updateUserStatusBodySchema,
} from '../validators/rbacValidator.js';

export const rbacPublicRouter = Router();
rbacPublicRouter.get('/me', authenticate, getMyPermissionsHandler);

export const adminRbacRouter = Router();
adminRbacRouter.use(authenticate, authorize('admin'));

adminRbacRouter.get('/policies', requirePermission(PERMISSIONS.RBAC_READ), getRbacPoliciesHandler);
adminRbacRouter.get(
  '/users',
  requirePermission(PERMISSIONS.RBAC_READ),
  validateRequest({ query: listRbacUsersQuerySchema }),
  listRbacUsersHandler
);
adminRbacRouter.patch(
  '/users/:id/role',
  requirePermission(PERMISSIONS.RBAC_MANAGE),
  validateRequest({ params: rbacUserIdParamSchema, body: updateUserRoleBodySchema }),
  updateUserRoleHandler
);
adminRbacRouter.patch(
  '/users/:id/status',
  requirePermission(PERMISSIONS.RBAC_MANAGE),
  validateRequest({ params: rbacUserIdParamSchema, body: updateUserStatusBodySchema }),
  updateUserStatusHandler
);
