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

export function getStudentDashboardAnalyticsApi() {
  return apiRequest('/analytics/student/dashboard');
}

export function getStudentProgressAnalyticsApi(params = {}) {
  return apiRequest(`/analytics/student/progress${buildQueryString(params)}`);
}

export function getAdminAnalyticsOverviewApi(params = {}) {
  return apiRequest(`/admin/analytics/overview${buildQueryString(params)}`);
}
