export function formatDate(isoString) {
  if (!isoString) return '--';
  const date = new Date(isoString);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoString) {
  if (!isoString) return '--';
  const date = new Date(isoString);
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(isoString) {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(isoString);
}

export const APPLICATION_STATUS_META = {
  applied: { label: 'Applied', tone: 'blue' },
  shortlisted: { label: 'Shortlisted', tone: 'pink' },
  assessment: { label: 'Assessment', tone: 'indigo' },
  interview: { label: 'Interview', tone: 'amber' },
  offered: { label: 'Offered', tone: 'emerald' },
  rejected: { label: 'Rejected', tone: 'slate' },
  withdrawn: { label: 'Withdrawn', tone: 'slate' },
};

export const DIFFICULTY_META = {
  easy: { label: 'Easy', tone: 'emerald' },
  medium: { label: 'Medium', tone: 'amber' },
  hard: { label: 'Hard', tone: 'pink' },
};
