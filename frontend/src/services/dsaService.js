import { apiRequest } from './apiClient';

function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      searchParams.set(key, String(value).trim());
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export async function listDsaProblemsApi(params = {}) {
  return apiRequest(`/prep/dsa${buildQueryString(params)}`);
}

export async function createCustomDsaProblemApi(payload) {
  return apiRequest('/prep/dsa', {
    method: 'POST',
    body: payload,
  });
}

export async function upsertDsaProgressApi(problemId, payload) {
  return apiRequest(`/prep/dsa/${problemId}/progress`, {
    method: 'PUT',
    body: payload,
  });
}

export async function deleteCustomDsaProblemApi(problemId) {
  return apiRequest(`/prep/dsa/${problemId}`, {
    method: 'DELETE',
  });
}
