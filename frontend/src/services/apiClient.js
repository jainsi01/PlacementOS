const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let inMemoryToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
  inMemoryToken = token || null;
}

export function getAccessToken() {
  return inMemoryToken;
}

async function performRefresh() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) {
          setAccessToken(null);
          return null;
        }
        const payload = await res.json().catch(() => null);
        const token = payload?.data?.accessToken || null;
        setAccessToken(token);
        return payload?.data ?? null;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/**
 * HTTP client configured for the PlacementOS /api/v1 REST contract.
 * Supports credentialed refresh cookies and automatic token-refresh retry on 401 TOKEN_EXPIRED.
 */
export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', body, headers = {}, isFormData = false, skipAuthRefresh = false } = options;

  const buildHeaders = () => {
    const reqHeaders = { ...headers };
    if (!isFormData) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (inMemoryToken) {
      reqHeaders.Authorization = `Bearer ${inMemoryToken}`;
    }
    return reqHeaders;
  };

  const execute = () =>
    fetch(`${BASE_URL}${endpoint}`, {
      method,
      credentials: 'include',
      headers: buildHeaders(),
      body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
    });

  let response = await execute();
  let payload = await response.json().catch(() => null);

  if (
    response.status === 401 &&
    !skipAuthRefresh &&
    !endpoint.startsWith('/auth/login') &&
    !endpoint.startsWith('/auth/register') &&
    !endpoint.startsWith('/auth/refresh')
  ) {
    const refreshed = await performRefresh();
    if (refreshed?.accessToken) {
      response = await execute();
      payload = await response.json().catch(() => null);
    }
  }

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

export function checkApiHealth() {
  return apiRequest('/health', { skipAuthRefresh: true });
}
