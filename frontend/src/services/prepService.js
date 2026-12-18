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

export function listPrepModulesApi(params = {}) {
  return apiRequest(`/prep/modules${buildQueryString(params)}`);
}

export function updatePrepModuleProgressApi(moduleId, payload) {
  return apiRequest(`/prep/modules/${moduleId}/progress`, {
    method: 'PUT',
    body: payload,
  });
}

export function listQuizzesApi(params = {}) {
  return apiRequest(`/prep/quizzes${buildQueryString(params)}`);
}

export function getQuizForAttemptApi(quizId) {
  return apiRequest(`/prep/quizzes/${quizId}`);
}

export function submitQuizAttemptApi(quizId, payload) {
  return apiRequest(`/prep/quizzes/${quizId}/attempt`, {
    method: 'POST',
    body: payload,
  });
}
