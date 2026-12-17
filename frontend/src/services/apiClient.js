const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let inMemoryToken = null;

export function setAccessToken(token) {
  inMemoryToken = token;
}

export function getAccessToken() {
  return inMemoryToken;
}

/**
 * HTTP client pre-configured for the PlacementOS /api/v1 REST contract.
 * Supports credentialed refresh cookies and structured error envelopes.
 */
export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', body, headers = {}, isFormData = false } = options;

  const requestHeaders = { ...headers };
  if (!isFormData) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  if (inMemoryToken) {
    requestHeaders.Authorization = `Bearer ${inMemoryToken}`;
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    credentials: 'include',
    headers: requestHeaders,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.code = payload?.error?.code;
    error.details = payload?.error?.details;
    throw error;
  }

  return payload?.data ?? payload;
}
