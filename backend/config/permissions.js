export const ROLES = Object.freeze({
  STUDENT: 'student',
  ADMIN: 'admin',
});

export const PERMISSIONS = Object.freeze({
  PROFILE_READ_OWN: 'profile:read:own',
  PROFILE_UPDATE_OWN: 'profile:update:own',
  RESUMES_MANAGE_OWN: 'resumes:manage:own',
  JOBS_READ: 'jobs:read',
  APPLICATIONS_MANAGE_OWN: 'applications:manage:own',
  INTERVIEWS_READ_OWN: 'interviews:read:own',
  PREP_MANAGE_OWN: 'prep:manage:own',
  MOCK_INTERVIEW_OWN: 'mock_interview:own',
  NOTIFICATIONS_READ_OWN: 'notifications:read:own',

  STUDENTS_READ: 'students:read',
  STUDENTS_VERIFY: 'students:verify',
  STUDENTS_MANAGE: 'students:manage',
  COMPANIES_MANAGE: 'companies:manage',
  JOBS_MANAGE: 'jobs:manage',
  APPLICATIONS_MANAGE_ALL: 'applications:manage:all',
  INTERVIEWS_MANAGE_ALL: 'interviews:manage:all',
  ANNOUNCEMENTS_MANAGE: 'announcements:manage',
  ANALYTICS_ADMIN_READ: 'analytics:admin:read',
  DATABASE_MANAGE: 'database:manage',
  AUDIT_READ: 'audit:read',
  RBAC_READ: 'rbac:read',
  RBAC_MANAGE: 'rbac:manage',
});

export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.STUDENT]: [
    PERMISSIONS.PROFILE_READ_OWN,
    PERMISSIONS.PROFILE_UPDATE_OWN,
    PERMISSIONS.RESUMES_MANAGE_OWN,
    PERMISSIONS.JOBS_READ,
    PERMISSIONS.APPLICATIONS_MANAGE_OWN,
    PERMISSIONS.INTERVIEWS_READ_OWN,
    PERMISSIONS.PREP_MANAGE_OWN,
    PERMISSIONS.MOCK_INTERVIEW_OWN,
    PERMISSIONS.NOTIFICATIONS_READ_OWN,
  ],
  [ROLES.ADMIN]: [
    PERMISSIONS.JOBS_READ,
    PERMISSIONS.STUDENTS_READ,
    PERMISSIONS.STUDENTS_VERIFY,
    PERMISSIONS.STUDENTS_MANAGE,
    PERMISSIONS.COMPANIES_MANAGE,
    PERMISSIONS.JOBS_MANAGE,
    PERMISSIONS.APPLICATIONS_MANAGE_ALL,
    PERMISSIONS.INTERVIEWS_MANAGE_ALL,
    PERMISSIONS.ANNOUNCEMENTS_MANAGE,
    PERMISSIONS.ANALYTICS_ADMIN_READ,
    PERMISSIONS.DATABASE_MANAGE,
    PERMISSIONS.AUDIT_READ,
    PERMISSIONS.RBAC_READ,
    PERMISSIONS.RBAC_MANAGE,
  ],
});

export function getPermissionsForRole(role) {
  return ROLE_PERMISSIONS[role] || [];
}

export function roleHasPermission(role, permission) {
  return getPermissionsForRole(role).includes(permission);
}
