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

export function listMyResumesApi(params = {}) {
  return apiRequest(`/resumes${buildQueryString(params)}`);
}

export function uploadResumeApi(file, title = '') {
  const formData = new FormData();
  formData.append('resume', file);
  if (title.trim()) {
    formData.append('title', title.trim());
  }
  return apiRequest('/resumes', {
    method: 'POST',
    body: formData,
    isFormData: true,
  });
}

export function setDefaultResumeApi(resumeId) {
  return apiRequest(`/resumes/${resumeId}/default`, {
    method: 'PATCH',
  });
}

export function deleteResumeApi(resumeId) {
  return apiRequest(`/resumes/${resumeId}`, {
    method: 'DELETE',
  });
}

export function analyzeResumeApi(resumeId, { force = false } = {}) {
  return apiRequest(`/resumes/${resumeId}/analyze${force ? '?force=true' : ''}`, {
    method: 'POST',
  });
}

export function matchJobWithResumeApi(jobId, { resumeId, force = false }) {
  return apiRequest(`/jobs/${jobId}/match`, {
    method: 'POST',
    body: { resumeId, force },
  });
}

export function getAiUsageApi() {
  return apiRequest('/ai/usage');
}

export function startMockInterviewApi(payload) {
  return apiRequest('/mock-interviews', {
    method: 'POST',
    body: payload,
  });
}

export function listMockInterviewsApi(params = {}) {
  return apiRequest(`/mock-interviews${buildQueryString(params)}`);
}

export function getMockInterviewApi(sessionId) {
  return apiRequest(`/mock-interviews/${sessionId}`);
}

export function sendMockInterviewAnswerApi(sessionId, content) {
  return apiRequest(`/mock-interviews/${sessionId}/message`, {
    method: 'POST',
    body: { content },
  });
}

export function completeMockInterviewApi(sessionId) {
  return apiRequest(`/mock-interviews/${sessionId}/complete`, {
    method: 'POST',
  });
}
