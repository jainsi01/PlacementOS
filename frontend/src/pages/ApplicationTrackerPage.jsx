import { useEffect, useState } from 'react';
import { CalendarClock, Columns3, Eye, MapPin, Search, Table as TableIcon, Trash2 } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Input, Textarea } from '../components/Input';
import { Dropdown } from '../components/Dropdown';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { DataTable } from '../components/Table';
import { ConfirmDialog, Modal } from '../components/Modal';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  listMyApplicationsApi,
  updateApplicationNotesApi,
  withdrawApplicationApi,
} from '../services/applicationService';
import { listMyInterviewsApi, updateInterviewNotesApi } from '../services/interviewService';
import { APPLICATION_STATUS_META, formatDate, formatDateTime } from '../utils/formatters';

const KANBAN_COLUMNS = [
  { key: 'applied', title: 'Applied' },
  { key: 'assessment', title: 'Assessment' },
  { key: 'shortlisted', title: 'Shortlisted' },
  { key: 'interview', title: 'Interview' },
  { key: 'offered', title: 'Offered' },
];

const INTERVIEW_STATUS_TONE = {
  scheduled: 'blue',
  rescheduled: 'pink',
  completed: 'emerald',
  cancelled: 'slate',
};

export default function ApplicationTrackerPage() {
  const { addToast } = useToast();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [interviews, setInterviews] = useState([]);
  const [interviewsLoading, setInterviewsLoading] = useState(true);
  const [interviewsError, setInterviewsError] = useState('');

  const [viewMode, setViewMode] = useState('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedSearch = useDebounce(search, 250);

  const [activeApp, setActiveApp] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState(null);

  const [activeInterview, setActiveInterview] = useState(null);
  const [interviewNotesDraft, setInterviewNotesDraft] = useState('');
  const [savingInterviewNotes, setSavingInterviewNotes] = useState(false);

  useEffect(() => {
    let active = true;
    listMyApplicationsApi({
      q: debouncedSearch,
      status: statusFilter,
      page: 1,
      limit: 50,
    })
      .then((items) => {
        if (active) {
          setApplications(items);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    let active = true;
    listMyInterviewsApi({ timeframe: 'all', page: 1, limit: 50 })
      .then((items) => {
        if (active) {
          setInterviews(items);
          setInterviewsError('');
        }
      })
      .catch((err) => {
        if (active) setInterviewsError(err.message);
      })
      .finally(() => {
        if (active) setInterviewsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const openDetails = (app) => {
    setActiveApp(app);
    setNotesDraft(app.notes || '');
  };

  const openInterviewModal = (iv) => {
    setActiveInterview(iv);
    setInterviewNotesDraft(iv.prepNotes || '');
  };

  const handleSaveNotes = async () => {
    if (!activeApp) return;
    setSavingNotes(true);
    try {
      const updated = await updateApplicationNotesApi(activeApp.id, notesDraft);
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setActiveApp(updated);
      addToast({ title: 'Preparation notes saved', message: `Updated notes for ${activeApp.companyName}.` });
    } catch (err) {
      addToast({ title: 'Could not save notes', message: err.message, variant: 'error' });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSaveInterviewNotes = async () => {
    if (!activeInterview) return;
    setSavingInterviewNotes(true);
    try {
      const updated = await updateInterviewNotesApi(activeInterview.id, interviewNotesDraft);
      setInterviews((prev) => prev.map((iv) => (iv.id === updated.id ? updated : iv)));
      setActiveInterview(updated);
      addToast({ title: 'Interview prep notes saved', message: `Saved notes for ${updated.roundName}.` });
    } catch (err) {
      addToast({ title: 'Could not save interview notes', message: err.message, variant: 'error' });
    } finally {
      setSavingInterviewNotes(false);
    }
  };

  const handleWithdraw = async (target) => {
    try {
      const updated = await withdrawApplicationApi(target.id);
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setInterviews((prev) =>
        prev.map((iv) => (iv.applicationId === updated.id ? { ...iv, status: 'cancelled' } : iv))
      );
      addToast({
        title: 'Application withdrawn',
        message: `Withdrew application from ${target.companyName}.`,
        variant: 'info',
      });
    } catch (err) {
      addToast({ title: 'Withdrawal failed', message: err.message, variant: 'error' });
    }
  };

  const columns = [
    {
      key: 'company',
      header: 'Company & Role',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink">{row.companyName}</p>
          <p className="text-xs text-ink-muted">{row.roleTitle}</p>
        </div>
      ),
    },
    {
      key: 'ctcDisplay',
      header: 'Package',
      render: (row) => <span className="font-medium text-ink">{row.ctcDisplay}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const meta = APPLICATION_STATUS_META[row.status] || { label: row.status, tone: 'slate' };
        return (
          <Badge tone={meta.tone} dot>
            {meta.label}
          </Badge>
        );
      },
    },
    {
      key: 'currentRound',
      header: 'Current Stage',
      render: (row) => <span className="text-xs text-ink-secondary">{row.currentRound}</span>,
    },
    {
      key: 'appliedAt',
      header: 'Applied On',
      render: (row) => <span className="text-xs text-ink-muted">{formatDate(row.appliedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button variant="outline" size="sm" onClick={() => openDetails(row)}>
            <Eye className="h-3.5 w-3.5" />
            Details
          </Button>
          {!['offered', 'rejected', 'withdrawn'].includes(row.status) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setWithdrawTarget(row)}
              aria-label={`Withdraw ${row.companyName} application`}
            >
              <Trash2 className="h-3.5 w-3.5 text-secondary-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Application Tracker & Interview Schedule"
        subtitle="Track status transitions, round timelines, scheduled interviews, and preparation notes."
        actions={
          <div className="inline-flex rounded-control border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'table' ? 'bg-primary-50 text-primary-700' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'kanban' ? 'bg-primary-50 text-primary-700' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('interviews')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'interviews' ? 'bg-secondary-50 text-secondary-700' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Interviews ({interviews.length})
            </button>
          </div>
        }
      />

      {error && viewMode !== 'interviews' && (
        <AlertBanner variant="error" title="Could not load applications" message={error} className="mb-5" />
      )}
      {interviewsError && viewMode === 'interviews' && (
        <AlertBanner variant="error" title="Could not load interviews" message={interviewsError} className="mb-5" />
      )}

      {viewMode !== 'interviews' && (
        <div className="mb-6 flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
          <Input
            icon={Search}
            placeholder="Filter applications by company or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            wrapperClassName="w-full sm:max-w-sm"
          />
          <Dropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'applied', label: 'Applied' },
              { value: 'assessment', label: 'Assessment' },
              { value: 'shortlisted', label: 'Shortlisted' },
              { value: 'interview', label: 'Interview' },
              { value: 'offered', label: 'Offered' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'withdrawn', label: 'Withdrawn' },
            ]}
          />
        </div>
      )}

      {viewMode === 'interviews' ? (
        interviewsLoading ? (
          <LoadingSkeleton rows={4} />
        ) : !interviews.length ? (
          <EmptyState
            icon={CalendarClock}
            title="No interviews scheduled yet"
            description="Confirmed interview slots from the Placement Cell will appear here automatically."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {interviews.map((iv) => (
              <div
                key={iv.id}
                className="flex flex-col justify-between rounded-card border border-line bg-surface p-5 shadow-card"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-primary-600">
                        {iv.companyName}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-ink">{iv.roundName}</h3>
                      <p className="text-xs text-ink-muted">{iv.roleTitle}</p>
                    </div>
                    <Badge tone={INTERVIEW_STATUS_TONE[iv.status] || 'slate'} dot>
                      {iv.status}
                    </Badge>
                  </div>

                  <div className="mt-4 space-y-1.5 rounded-control border border-line bg-canvas p-3 text-xs text-ink-secondary">
                    <p className="font-semibold text-ink">{formatDateTime(iv.scheduledAt)} ({iv.durationMinutes} min)</p>
                    <p className="inline-flex items-center gap-1.5 text-ink-muted">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {iv.mode === 'online' ? 'Online' : 'In-Person'}: {iv.locationOrLink}
                    </p>
                  </div>

                  {iv.prepNotes && (
                    <p className="mt-3 text-xs text-ink-secondary line-clamp-2">Notes: {iv.prepNotes}</p>
                  )}
                </div>

                <div className="mt-4 flex justify-end border-t border-line pt-3">
                  <Button variant="outline" size="sm" onClick={() => openInterviewModal(iv)}>
                    Edit Prep Notes
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={columns}
          rows={applications}
          onRowClick={openDetails}
          emptyState={
            <EmptyState
              title="No applications found"
              description="Submit an application from Job Listings or adjust your active filters."
            />
          }
        />
      ) : (
        <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-5">
          {KANBAN_COLUMNS.map((col) => {
            const colItems = applications.filter((a) => a.status === col.key);
            return (
              <div key={col.key} className="rounded-card border border-line bg-surface p-3.5 shadow-card min-w-[230px]">
                <div className="mb-3 flex items-center justify-between border-b border-line pb-2.5">
                  <span className="text-xs font-semibold text-ink">{col.title}</span>
                  <Badge tone="blue">{colItems.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {colItems.length === 0 ? (
                    <p className="py-6 text-center text-xs text-ink-subtle">No items</p>
                  ) : (
                    colItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openDetails(item)}
                        className="w-full rounded-control border border-line bg-canvas p-3 text-left transition-colors hover:border-primary-200 hover:bg-primary-50/40"
                      >
                        <p className="text-xs font-semibold text-ink">{item.companyName}</p>
                        <p className="mt-0.5 text-[11px] text-ink-muted line-clamp-1">{item.roleTitle}</p>
                        <div className="mt-2.5 flex items-center justify-between text-[11px]">
                          <span className="font-medium text-primary-700">{item.ctcDisplay}</span>
                          <span className="text-ink-subtle">{formatDate(item.appliedAt)}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Application Detail Modal */}
      <Modal
        open={Boolean(activeApp)}
        onClose={() => setActiveApp(null)}
        title={activeApp ? `${activeApp.companyName} — ${activeApp.roleTitle}` : ''}
        subtitle={activeApp ? `Submitted Resume: ${activeApp.resumeTitle}` : ''}
        size="lg"
        footer={
          activeApp && (
            <>
              <Button variant="outline" onClick={() => setActiveApp(null)}>
                Close
              </Button>
              <Button loading={savingNotes} onClick={handleSaveNotes}>
                Save Notes
              </Button>
            </>
          )
        }
      >
        {activeApp && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas p-3.5 text-xs">
              <div>
                <span className="text-ink-muted">Current Stage:</span>{' '}
                <span className="font-semibold text-ink">{activeApp.currentRound}</span>
              </div>
              <Badge tone={APPLICATION_STATUS_META[activeApp.status]?.tone || 'blue'} dot>
                {APPLICATION_STATUS_META[activeApp.status]?.label || activeApp.status}
              </Badge>
            </div>

            {activeApp.nextInterviewAt && (
              <div className="rounded-control border border-secondary-200 bg-secondary-50/70 p-3.5 text-xs text-secondary-900">
                <p className="font-semibold">Scheduled Round: {formatDateTime(activeApp.nextInterviewAt)}</p>
                <p className="mt-0.5">{activeApp.interviewMode}</p>
              </div>
            )}

            <div>
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Status Timeline
              </h4>
              <ol className="space-y-3 border-l-2 border-primary-200 pl-4">
                {(activeApp.timeline || []).map((step, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary-600 ring-4 ring-surface" />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">{step.stage}</span>
                      <span className="text-ink-muted">{formatDateTime(step.date)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-secondary">{step.note}</p>
                  </li>
                ))}
              </ol>
            </div>

            <Textarea
              label="Personal Preparation Notes"
              rows={3}
              placeholder="Track round-specific topics, interviewer questions, or follow-up items..."
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
            />
          </div>
        )}
      </Modal>

      {/* Interview Prep Notes Modal */}
      <Modal
        open={Boolean(activeInterview)}
        onClose={() => setActiveInterview(null)}
        title={activeInterview ? `${activeInterview.companyName} — ${activeInterview.roundName}` : ''}
        subtitle={activeInterview ? formatDateTime(activeInterview.scheduledAt) : ''}
        size="md"
        footer={
          activeInterview && (
            <>
              <Button variant="outline" onClick={() => setActiveInterview(null)}>
                Close
              </Button>
              <Button loading={savingInterviewNotes} onClick={handleSaveInterviewNotes}>
                Save Prep Notes
              </Button>
            </>
          )
        }
      >
        {activeInterview && (
          <div className="space-y-4 text-xs">
            <div className="rounded-control border border-line bg-canvas p-3">
              <p className="font-semibold text-ink">
                {activeInterview.mode === 'online' ? 'Online Meeting Link' : 'Venue'}
              </p>
              <p className="mt-1 text-ink-secondary">{activeInterview.locationOrLink}</p>
            </div>
            <Textarea
              label="Round Preparation Notes"
              rows={4}
              placeholder="Add topics to review, system design reminders, or questions to ask..."
              value={interviewNotesDraft}
              onChange={(e) => setInterviewNotesDraft(e.target.value)}
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        onClose={() => setWithdrawTarget(null)}
        onConfirm={() => handleWithdraw(withdrawTarget)}
        title="Withdraw Application"
        message={
          withdrawTarget
            ? `Withdraw your application for ${withdrawTarget.roleTitle} at ${withdrawTarget.companyName}? This action cannot be undone for the current drive.`
            : ''
        }
        confirmLabel="Withdraw Application"
      />
    </AppLayout>
  );
}
