import { apiRequest } from './apiClient';

function buildQueryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export async function listStudentJobsApi(params = {}) {
  const data = await apiRequest(`/jobs${buildQueryString(params)}`);
  return Array.isArray(data) ? data : data?.items || [];
}

export function getStudentJobByIdApi(jobId) {
  return apiRequest(`/jobs/${jobId}`);
}

export async function listAdminJobsApi(params = {}) {
  const data = await apiRequest(`/admin/jobs${buildQueryString(params)}`);
  return Array.isArray(data) ? data : data?.items || [];
}

export function createJobApi(payload) {
  return apiRequest('/admin/jobs', {
    method: 'POST',
    body: payload,
  });
}

export function updateJobApi(jobId, payload) {
  return apiRequest(`/admin/jobs/${jobId}`, {
    method: 'PUT',
    body: payload,
  });
}

export function updateJobStatusApi(jobId, status) {
  return apiRequest(`/admin/jobs/${jobId}/status`, {
    method: 'PATCH',
    body: { status },
  });
}

export function deleteJobApi(jobId) {
  return apiRequest(`/admin/jobs/${jobId}`, {
    method: 'DELETE',
  });
}
