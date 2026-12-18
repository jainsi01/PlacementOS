import { apiRequest } from './apiClient';

export function getMyPermissionsApi() {
  return apiRequest('/rbac/me');
}

export function getRbacPoliciesApi() {
  return apiRequest('/admin/rbac/policies');
}

export function listRbacUsersApi(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return apiRequest(`/admin/rbac/users${qs ? `?${qs}` : ''}`);
}

export function updateRbacUserRoleApi(userId, role) {
  return apiRequest(`/admin/rbac/users/${userId}/role`, {
    method: 'PATCH',
    body: { role },
  });
}

export function updateRbacUserStatusApi(userId, isActive) {
  return apiRequest(`/admin/rbac/users/${userId}/status`, {
    method: 'PATCH',
    body: { isActive },
  });
}
