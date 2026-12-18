import { apiRequest, setAccessToken } from './apiClient';

export async function registerStudentApi(payload) {
  const data = await apiRequest('/auth/register', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  });
  setAccessToken(data?.accessToken);
  return data;
}

export async function loginApi({ email, password, roleHint }) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password, roleHint },
    skipAuthRefresh: true,
  });
  setAccessToken(data?.accessToken);
  return data;
}

export async function refreshSessionApi() {
  const data = await apiRequest('/auth/refresh', {
    method: 'POST',
    skipAuthRefresh: true,
  });
  setAccessToken(data?.accessToken);
  return data;
}

export async function logoutApi() {
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
      skipAuthRefresh: true,
    });
  } finally {
    setAccessToken(null);
  }
}

export function getCurrentUserApi() {
  return apiRequest('/auth/me');
}

export async function changePasswordApi({ currentPassword, newPassword }) {
  const data = await apiRequest('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
  if (data?.accessToken) {
    setAccessToken(data.accessToken);
  }
  return data;
}
