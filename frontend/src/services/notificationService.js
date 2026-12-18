import { apiRequest } from './apiClient';

export const NOTIFICATIONS_UPDATED_EVENT = 'placementos:notifications-updated';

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

function emitNotificationsUpdated(unreadCount) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(NOTIFICATIONS_UPDATED_EVENT, {
        detail: { unreadCount },
      })
    );
  }
}

export async function listMyNotificationsApi(params = {}) {
  const data = await apiRequest(`/notifications${buildQueryString(params)}`);
  if (typeof data?.unreadCount === 'number') {
    emitNotificationsUpdated(data.unreadCount);
  }
  return data;
}

export async function markNotificationReadApi(notificationId) {
  const data = await apiRequest(`/notifications/${notificationId}/read`, {
    method: 'PATCH',
  });
  if (typeof data?.unreadCount === 'number') {
    emitNotificationsUpdated(data.unreadCount);
  }
  return data;
}

export async function markAllNotificationsReadApi() {
  const data = await apiRequest('/notifications/read-all', {
    method: 'PATCH',
  });
  if (typeof data?.unreadCount === 'number') {
    emitNotificationsUpdated(data.unreadCount);
  }
  return data;
}

export async function deleteNotificationApi(notificationId) {
  const data = await apiRequest(`/notifications/${notificationId}`, {
    method: 'DELETE',
  });
  if (typeof data?.unreadCount === 'number') {
    emitNotificationsUpdated(data.unreadCount);
  }
  return data;
}
