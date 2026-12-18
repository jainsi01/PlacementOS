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

export async function listMyInterviewsApi(params = {}) {
  const data = await apiRequest(`/interviews/me${buildQs(params)}`);
  return Array.isArray(data) ? data : data?.items || [];
}

export function updateInterviewNotesApi(interviewId, prepNotes) {
  return apiRequest(`/interviews/${interviewId}/notes`, {
    method: 'PATCH',
    body: { prepNotes },
  });
}

export async function listAdminInterviewsApi(params = {}) {
  const data = await apiRequest(`/admin/interviews${buildQs(params)}`);
  return Array.isArray(data) ? data : data?.items || [];
}

export function scheduleInterviewApi(payload) {
  return apiRequest('/admin/interviews', {
    method: 'POST',
    body: payload,
  });
}

export function updateInterviewApi(interviewId, payload) {
  return apiRequest(`/admin/interviews/${interviewId}`, {
    method: 'PATCH',
    body: payload,
  });
}
