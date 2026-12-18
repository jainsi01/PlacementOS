import { apiRequest } from './apiClient';

export function getOwnProfileApi() {
  return apiRequest('/students/profile');
}

export function updateOwnProfileApi(payload) {
  return apiRequest('/students/profile', {
    method: 'PUT',
    body: payload,
  });
}

export async function listAdminStudentsApi(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      search.set(key, String(value));
    }
  });
  const queryString = search.toString();
  const data = await apiRequest(`/admin/students${queryString ? `?${queryString}` : ''}`);
  return { items: Array.isArray(data) ? data : data?.items || [] };
}

export function getAdminStudentDetailsApi(studentId) {
  return apiRequest(`/admin/students/${studentId}`);
}

export function verifyAdminStudentApi(studentId, { status, notes = '' }) {
  return apiRequest(`/admin/students/${studentId}/verify`, {
    method: 'PATCH',
    body: { status, notes },
  });
}

export function overrideAdminStudentAcademicApi(studentId, payload) {
  return apiRequest(`/admin/students/${studentId}/academic`, {
    method: 'PATCH',
    body: payload,
  });
}

export function updateAdminStudentStatusApi(studentId, isActive) {
  return apiRequest(`/admin/students/${studentId}/status`, {
    method: 'PATCH',
    body: { isActive },
  });
}
