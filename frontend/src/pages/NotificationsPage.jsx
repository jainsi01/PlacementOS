import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bell, CheckCheck, Circle, Trash2 } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { useToast } from '../context/ToastContext';
import {
  deleteNotificationApi,
  listMyNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../services/notificationService';
import { formatDateTime, formatRelativeTime } from '../utils/formatters';

const CATEGORY_META = {
  interview_scheduled: { label: 'Interview', tone: 'pink' },
  application_update: { label: 'Application', tone: 'blue' },
  announcement: { label: 'Announcement', tone: 'indigo' },
  profile_verified: { label: 'Verification', tone: 'emerald' },
  system: { label: 'System', tone: 'slate' },
};

const TYPE_TABS = [
  { value: 'all', label: 'All Categories' },
  { value: 'interview_scheduled', label: 'Interviews' },
  { value: 'application_update', label: 'Applications' },
  { value: 'announcement', label: 'Announcements' },
  { value: 'profile_verified', label: 'Verification' },
  { value: 'system', label: 'System' },
];

export default function NotificationsPage() {
  const { addToast } = useToast();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [typeFilter, setTypeFilter] = useState('all');
  const [readFilter, setReadFilter] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    let active = true;
    const params = { limit: 50 };
    if (typeFilter !== 'all') params.type = typeFilter;
    if (readFilter === 'unread') params.isRead = 'false';
    if (readFilter === 'read') params.isRead = 'true';

    listMyNotificationsApi(params)
      .then((res) => {
        if (!active) return;
        setNotifications(Array.isArray(res?.notifications) ? res.notifications : []);
        setUnreadCount(typeof res?.unreadCount === 'number' ? res.unreadCount : 0);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err?.message || 'Unable to load notifications.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [typeFilter, readFilter, refreshTick]);

  const handleMarkRead = async (notificationId) => {
    setBusyId(notificationId);
    try {
      await markNotificationReadApi(notificationId);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Action failed',
        message: err?.message || 'Could not mark notification as read.',
      });
    } finally {
      setBusyId('');
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsReadApi();
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'All caught up',
        message: 'All notifications marked as read.',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Action failed',
        message: err?.message || 'Could not mark all notifications as read.',
      });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (notificationId) => {
    setBusyId(notificationId);
    try {
      await deleteNotificationApi(notificationId);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Notification removed',
        message: 'Notification deleted from your inbox.',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Delete failed',
        message: err?.message || 'Could not delete notification.',
      });
    } finally {
      setBusyId('');
    }
  };

  const hasFilters = typeFilter !== 'all' || readFilter !== 'all';

  return (
    <AppLayout>
      <PageHeader
        title="Notifications"
        subtitle="Placement cell announcements, interview confirmations, and application updates."
        badge={unreadCount > 0 ? <Badge tone="pink">{unreadCount} Unread</Badge> : null}
        actions={
          unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={markingAll}
              onClick={handleMarkAllRead}
            >
              <CheckCheck className="h-4 w-4" />
              {markingAll ? 'Updating...' : 'Mark All Read'}
            </Button>
          )
        }
      />

      {errorMessage && (
        <AlertBanner
          variant="error"
          title="Unable to sync notifications"
          message={errorMessage}
          className="mb-5"
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
            >
              Retry
            </Button>
          }
        />
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-3.5 shadow-card">
        <div className="flex flex-wrap gap-1.5">
          {TYPE_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setTypeFilter(tab.value)}
              className={`rounded-control px-3 py-1.5 text-xs font-medium transition-colors ${
                typeFilter === tab.value
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-ink-muted hover:bg-slate-50 hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-control border border-line bg-canvas p-0.5">
          {[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread' },
            { value: 'read', label: 'Read' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setReadFilter(opt.value)}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                readFilter === opt.value ? 'bg-surface text-ink shadow-card' : 'text-ink-muted'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-card border border-line bg-surface p-5 shadow-card">
          <LoadingSkeleton rows={5} />
        </div>
      ) : !notifications.length ? (
        <EmptyState
          icon={Bell}
          title={hasFilters ? 'No notifications in this view' : 'No notifications yet'}
          description={
            hasFilters
              ? 'You are up to date for the selected category and read state.'
              : 'Updates about job applications, interviews, and profile verification will appear here.'
          }
          action={
            hasFilters && (
              <Button
                variant="outline"
                onClick={() => {
                  setTypeFilter('all');
                  setReadFilter('all');
                }}
              >
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {notifications.map((item) => {
            const cat = CATEGORY_META[item.type] || CATEGORY_META.system;
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-3 p-4 transition-colors sm:flex-row sm:items-center ${
                  item.isRead ? 'bg-surface' : 'bg-primary-50/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-1.5 shrink-0">
                    {!item.isRead ? (
                      <Circle className="h-2.5 w-2.5 fill-secondary-500 text-secondary-500" />
                    ) : (
                      <Circle className="h-2.5 w-2.5 text-slate-300" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                      <Badge tone={cat.tone}>{cat.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.message}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
                      <span title={formatDateTime(item.createdAt)}>
                        {formatRelativeTime(item.createdAt)} · {formatDateTime(item.createdAt)}
                      </span>
                      {item.linkUrl && (
                        <Link
                          to={item.linkUrl}
                          className="inline-flex items-center gap-0.5 font-medium text-primary-600 hover:text-primary-700"
                        >
                          View details
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-start sm:self-center">
                  {!item.isRead && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleMarkRead(item.id)}
                    >
                      Mark Read
                    </Button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(item.id)}
                    title="Delete notification"
                    aria-label={`Delete notification ${item.title}`}
                    className="rounded-control border border-line bg-surface p-1.5 text-ink-muted transition-colors hover:border-secondary-200 hover:text-secondary-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppLayout>
  );
}
