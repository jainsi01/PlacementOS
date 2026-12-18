import { apiRequest } from './apiClient';

function buildQs(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export async function listMyApplicationsApi(params = {}) {
  const data = await apiRequest(`/applications/me${buildQs(params)}`);
  return Array.isArray(data) ? data : data?.items || [];
}

export function applyToJobApi({ jobId, resumeId }) {
  return apiRequest('/applications', {
    method: 'POST',
    body: { jobId, resumeId },
  });
}

export function updateApplicationNotesApi(applicationId, notes) {
  return apiRequest(`/applications/${applicationId}/notes`, {
    method: 'PATCH',
    body: { notes },
  });
}

export function withdrawApplicationApi(applicationId) {
  return apiRequest(`/applications/${applicationId}/withdraw`, {
    method: 'PATCH',
  });
}

export async function listJobApplicantsApi(jobId, params = {}) {
  const data = await apiRequest(`/admin/jobs/${jobId}/applicants${buildQs(params)}`);
  return Array.isArray(data) ? data : data?.items || [];
}

export function bulkUpdateApplicationStatusApi(payload) {
  return apiRequest('/admin/applications/bulk-status', {
    method: 'PATCH',
    body: payload,
  });
}
