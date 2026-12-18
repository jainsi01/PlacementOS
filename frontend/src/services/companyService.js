import { apiRequest } from './apiClient';

export async function listAdminCompaniesApi(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  const data = await apiRequest(`/admin/companies${qs ? `?${qs}` : ''}`);
  return Array.isArray(data) ? data : data?.items || [];
}

export function createCompanyApi(payload) {
  return apiRequest('/admin/companies', {
    method: 'POST',
    body: payload,
  });
}

export function updateCompanyApi(companyId, payload) {
  return apiRequest(`/admin/companies/${companyId}`, {
    method: 'PUT',
    body: payload,
  });
}

export function deleteCompanyApi(companyId) {
  return apiRequest(`/admin/companies/${companyId}`, {
    method: 'DELETE',
  });
}
