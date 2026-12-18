import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  ExternalLink,
  FileEdit,
  Filter,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Target,
  Trash2,
} from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card } from '../components/Card';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Input, Select, Textarea } from '../components/Input';
import { Dropdown } from '../components/Dropdown';
import { DataTable } from '../components/Table';
import { ConfirmDialog, Modal } from '../components/Modal';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { BarChart, ProgressBar } from '../components/Charts';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  createCustomDsaProblemApi,
  deleteCustomDsaProblemApi,
  listDsaProblemsApi,
  upsertDsaProgressApi,
} from '../services/dsaService';
import { DIFFICULTY_META } from '../utils/formatters';

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: 'all' },
  { label: 'To Do', value: 'todo' },
  { label: 'Attempted', value: 'attempted' },
  { label: 'Solved', value: 'solved' },
  { label: 'Revise', value: 'revise' },
];

const DIFFICULTY_OPTIONS = [
  { label: 'All Difficulties', value: 'all' },
  { label: 'Easy', value: 'easy' },
  { label: 'Medium', value: 'medium' },
  { label: 'Hard', value: 'hard' },
];

const PROGRESS_STATUS_OPTIONS = [
  { label: 'To Do', value: 'todo' },
  { label: 'Attempted', value: 'attempted' },
  { label: 'Solved', value: 'solved' },
  { label: 'Revise', value: 'revise' },
];

const DEFAULT_SUMMARY = {
  totalProblems: 0,
  solvedCount: 0,
  attemptedCount: 0,
  reviseCount: 0,
  solvedTodayCount: 0,
  byDifficulty: {
    easy: { total: 0, solved: 0 },
    medium: { total: 0, solved: 0 },
    hard: { total: 0, solved: 0 },
  },
  byTopic: [],
};

const EMPTY_CREATE_FORM = {
  title: '',
  difficulty: 'medium',
  topics: '',
  companyTags: '',
  externalUrl: '',
  timeComplexity: '',
  notes: '',
};

const DAILY_GOAL_STORAGE_KEY = 'placementos_dsa_daily_goal';

function readInitialDailyGoal() {
  try {
    const raw = window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY);
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 25) {
      return parsed;
    }
  } catch {
    // Ignore storage access failures
  }
  return 3;
}

export default function DsaTrackerPage() {
  const { addToast } = useToast();

  const [problems, setProblems] = useState([]);
  const [summary, setSummary] = useState(DEFAULT_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [dailyGoal, setDailyGoal] = useState(readInitialDailyGoal);
  const [savingProblemId, setSavingProblemId] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingProblem, setEditingProblem] = useState(null);
  const [progressForm, setProgressForm] = useState({
    status: 'todo',
    timeComplexity: '',
    spaceComplexity: '',
    notes: '',
  });
  const [savingNotes, setSavingNotes] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    let active = true;
    const params = { limit: 100 };
    if (difficultyFilter !== 'all') params.difficulty = difficultyFilter;
    if (statusFilter !== 'all') params.status = statusFilter;
    if (debouncedSearch.trim()) params.q = debouncedSearch.trim();

    listDsaProblemsApi(params)
      .then((data) => {
        if (!active) return;
        setProblems(Array.isArray(data?.problems) ? data.problems : []);
        setSummary(data?.summary || DEFAULT_SUMMARY);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err?.message || 'Unable to load DSA problems.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [difficultyFilter, statusFilter, debouncedSearch, refreshTick]);

  const updateDailyGoal = (delta) => {
    setDailyGoal((prev) => {
      const next = Math.min(25, Math.max(1, prev + delta));
      try {
        window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
  };

  const handleQuickStatusChange = async (problem, nextStatus) => {
    setSavingProblemId(problem.id);
    try {
      await upsertDsaProgressApi(problem.id, {
        status: nextStatus,
        notes: problem.notes || '',
        timeComplexity: problem.timeComplexity || '',
        spaceComplexity: problem.spaceComplexity || '',
      });
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Progress updated',
        message: `"${problem.title}" marked as ${nextStatus}.`,
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Update failed',
        message: err?.message || 'Could not update problem status.',
      });
    } finally {
      setSavingProblemId('');
    }
  };

  const openNotesModal = (problem) => {
    setEditingProblem(problem);
    setProgressForm({
      status: problem.status || 'todo',
      timeComplexity: problem.timeComplexity || '',
      spaceComplexity: problem.spaceComplexity || '',
      notes: problem.notes || '',
    });
  };

  const handleSaveNotes = async (e) => {
    e.preventDefault();
    if (!editingProblem) return;
    setSavingNotes(true);
    try {
      await upsertDsaProgressApi(editingProblem.id, progressForm);
      setEditingProblem(null);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Notes saved',
        message: `Updated complexity and notes for "${editingProblem.title}".`,
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Save failed',
        message: err?.message || 'Could not save problem notes.',
      });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleCreateProblem = async (e) => {
    e.preventDefault();
    const title = createForm.title.trim();
    const topics = createForm.topics
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const companyTags = createForm.companyTags
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    if (title.length < 2) {
      setCreateError('Problem title must be at least 2 characters.');
      return;
    }
    if (!topics.length) {
      setCreateError('Enter at least one topic (for example: Arrays, DP, Graphs).');
      return;
    }

    setCreateError('');
    setCreating(true);
    try {
      await createCustomDsaProblemApi({
        title,
        difficulty: createForm.difficulty,
        topics,
        companyTags,
        externalUrl: createForm.externalUrl.trim(),
        timeComplexity: createForm.timeComplexity.trim(),
        notes: createForm.notes.trim(),
      });
      setAddOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Custom problem added',
        message: `"${title}" has been added to your DSA sheet.`,
      });
    } catch (err) {
      setCreateError(err?.message || 'Could not create custom problem.');
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteCustomDsaProblemApi(target.id);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Problem removed',
        message: `"${target.title}" was deleted from your custom problems.`,
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Delete failed',
        message: err?.message || 'Could not delete problem.',
      });
    }
  };

  const clearFilters = () => {
    setSearch('');
    setDifficultyFilter('all');
    setStatusFilter('all');
  };

  const solvedPct = summary.totalProblems
    ? Math.round((summary.solvedCount / summary.totalProblems) * 100)
    : 0;

  const topicChartItems = useMemo(() => {
    if (!summary.byTopic?.length) return [];
    return summary.byTopic.slice(0, 7).map((item) => ({
      label: item.label,
      value: item.value,
    }));
  }, [summary.byTopic]);

  const columns = [
    {
      key: 'title',
      header: 'Problem',
      render: (row) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">{row.title}</span>
            {!row.isSystemCurated && <Badge tone="pink">Custom</Badge>}
            {row.externalUrl && (
              <a
                href={row.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
                title="Open external problem link"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {row.notes && <p className="line-clamp-1 text-xs text-ink-muted">{row.notes}</p>}
        </div>
      ),
    },
    {
      key: 'difficulty',
      header: 'Difficulty',
      render: (row) => {
        const meta = DIFFICULTY_META[row.difficulty] || { label: row.difficulty, tone: 'slate' };
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: 'topics',
      header: 'Topics & Companies',
      render: (row) => (
        <div className="flex max-w-[260px] flex-wrap gap-1.5">
          {(row.topics || []).map((topic) => (
            <Badge key={topic} tone="blue">
              {topic}
            </Badge>
          ))}
          {(row.companyTags || []).slice(0, 2).map((company) => (
            <Badge key={company} tone="slate">
              {company}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'complexity',
      header: 'Complexity',
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p className="font-medium text-ink-secondary">
            {row.timeComplexity || '--'}
            {row.spaceComplexity ? ` / ${row.spaceComplexity}` : ''}
          </p>
          <p className="text-ink-muted">
            {row.attemptsCount || 0} {row.attemptsCount === 1 ? 'attempt' : 'attempts'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <select
          value={row.status || 'todo'}
          disabled={savingProblemId === row.id}
          onChange={(e) => handleQuickStatusChange(row, e.target.value)}
          aria-label={`Status for ${row.title}`}
          className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:border-primary-500 focus:outline-none disabled:opacity-60"
        >
          {PROGRESS_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openNotesModal(row)}
            title="Edit notes and complexity"
            className="rounded-control border border-line bg-surface p-1.5 text-ink-muted transition-colors hover:border-primary-200 hover:text-primary-600"
          >
            <FileEdit className="h-3.5 w-3.5" />
          </button>
          {!row.isSystemCurated && (
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              title="Delete custom problem"
              className="rounded-control border border-line bg-surface p-1.5 text-ink-muted transition-colors hover:border-secondary-200 hover:text-secondary-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(search.trim() || difficultyFilter !== 'all' || statusFilter !== 'all');

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="DSA Problem Sheet"
          subtitle="Practice curated company patterns, record complexity notes, and track revision targets."
          actions={
            <Button icon={Plus} onClick={() => setAddOpen(true)}>
              Add Custom Problem
            </Button>
          }
        />

        {errorMessage && (
          <AlertBanner
            variant="error"
            title="Unable to sync DSA tracker"
            message={errorMessage}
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="p-5 animate-stagger-1">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-ink-muted">Solved Problems</p>
                <p className="mt-2 font-display text-2xl font-bold text-ink">
                  {summary.solvedCount}
                  <span className="ml-1 text-sm font-medium text-ink-muted">/ {summary.totalProblems}</span>
                </p>
                <p className="mt-1 text-xs text-ink-muted">{solvedPct}% sheet completion</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-control bg-primary-50 text-primary-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>
          </Card>

          <Card className="p-5 animate-stagger-2">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-ink-muted">Flagged for Revision</p>
                <p className="mt-2 font-display text-2xl font-bold text-ink">{summary.reviseCount}</p>
                <p className="mt-1 text-xs text-ink-muted">{summary.attemptedCount} currently attempted</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-control bg-secondary-50 text-secondary-600">
                <RotateCcw className="h-5 w-5" />
              </div>
            </div>
          </Card>

          <Card className="p-5 animate-stagger-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-ink-muted">Daily Practice Target</p>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateDailyGoal(-1)}
                      aria-label="Decrease daily goal"
                      className="rounded border border-line p-0.5 text-ink-muted hover:text-ink"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDailyGoal(1)}
                      aria-label="Increase daily goal"
                      className="rounded border border-line p-0.5 text-ink-muted hover:text-ink"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-ink">
                  {summary.solvedTodayCount}
                  <span className="ml-1 text-sm font-medium text-ink-muted">/ {dailyGoal} today</span>
                </p>
                <div className="mt-2.5">
                  <ProgressBar value={summary.solvedTodayCount} max={dailyGoal} tone="blend" />
                </div>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-600">
                {summary.solvedTodayCount >= dailyGoal ? (
                  <Flame className="h-5 w-5 text-secondary-600" />
                ) : (
                  <Target className="h-5 w-5" />
                )}
              </div>
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card title="Solved by Topic" subtitle="Problems completed across major DSA patterns" className="lg:col-span-7">
            {topicChartItems.length ? (
              <BarChart items={topicChartItems} accent="alternate" />
            ) : (
              <p className="py-12 text-center text-xs text-ink-muted">
                Solve or add problems to see your topic-wise progress breakdown.
              </p>
            )}
          </Card>

          <Card title="Difficulty Breakdown" subtitle="Progress across Easy, Medium, and Hard sets" className="lg:col-span-5">
            <div className="space-y-4 pt-2">
              {(['easy', 'medium', 'hard']).map((level) => {
                const stats = summary.byDifficulty?.[level] || { total: 0, solved: 0 };
                const meta = DIFFICULTY_META[level];
                const tone = level === 'hard' ? 'pink' : level === 'medium' ? 'blend' : 'blue';
                return (
                  <div key={level} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{meta.label}</span>
                      <span className="text-ink-muted">
                        {stats.solved} / {stats.total} solved
                      </span>
                    </div>
                    <ProgressBar value={stats.solved} max={stats.total || 1} tone={tone} height="md" />
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <Card className="p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="w-full md:max-w-sm">
              <Input
                icon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by problem, topic, or company..."
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Dropdown
                label="Difficulty"
                icon={Filter}
                value={difficultyFilter}
                options={DIFFICULTY_OPTIONS}
                onChange={setDifficultyFilter}
              />
              <Dropdown
                label="Status"
                icon={Filter}
                value={statusFilter}
                options={STATUS_OPTIONS}
                onChange={setStatusFilter}
              />
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Reset
                </Button>
              )}
            </div>
          </div>
        </Card>

        {loading ? (
          <Card className="p-5">
            <LoadingSkeleton rows={6} />
          </Card>
        ) : (
          <DataTable
            columns={columns}
            rows={problems}
            emptyState={
              <EmptyState
                icon={Code2}
                title={hasFilters ? 'No matching DSA problems' : 'No DSA problems found'}
                description={
                  hasFilters
                    ? 'Try clearing or adjusting your search query, difficulty, or status filters.'
                    : 'Add your own custom problem to start building your placement prep tracker.'
                }
                action={
                  hasFilters ? (
                    <Button variant="outline" onClick={clearFilters}>
                      Clear Filters
                    </Button>
                  ) : (
                    <Button icon={Plus} onClick={() => setAddOpen(true)}>
                      Add Custom Problem
                    </Button>
                  )
                }
              />
            }
          />
        )}
      </div>

      <Modal
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setCreateError('');
        }}
        title="Add Custom DSA Problem"
        subtitle="Track company-specific or personal practice problems alongside the curated sheet."
      >
        <form id="create-dsa-form" onSubmit={handleCreateProblem} className="space-y-4">
          {createError && <AlertBanner variant="error" message={createError} />}
          <Input
            label="Problem Title"
            required
            value={createForm.title}
            onChange={(e) => setCreateForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g., Course Schedule II"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Difficulty"
              required
              value={createForm.difficulty}
              onChange={(e) => setCreateForm((p) => ({ ...p, difficulty: e.target.value }))}
              options={[
                { label: 'Easy', value: 'easy' },
                { label: 'Medium', value: 'medium' },
                { label: 'Hard', value: 'hard' },
              ]}
            />
            <Input
              label="Time Complexity"
              value={createForm.timeComplexity}
              onChange={(e) => setCreateForm((p) => ({ ...p, timeComplexity: e.target.value }))}
              placeholder="e.g., O(V + E)"
            />
          </div>
          <Input
            label="Topics (comma-separated)"
            required
            value={createForm.topics}
            onChange={(e) => setCreateForm((p) => ({ ...p, topics: e.target.value }))}
            placeholder="Graphs, Topological Sort"
          />
          <Input
            label="Company Tags (comma-separated)"
            value={createForm.companyTags}
            onChange={(e) => setCreateForm((p) => ({ ...p, companyTags: e.target.value }))}
            placeholder="Amazon, Microsoft"
          />
          <Input
            label="External Problem URL"
            type="url"
            value={createForm.externalUrl}
            onChange={(e) => setCreateForm((p) => ({ ...p, externalUrl: e.target.value }))}
            placeholder="https://leetcode.com/problems/..."
          />
          <Textarea
            label="Initial Notes / Approach"
            rows={3}
            value={createForm.notes}
            onChange={(e) => setCreateForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Key edge cases, recurrence relation, or optimal pattern..."
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAddOpen(false);
                setCreateError('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? 'Adding...' : 'Add Problem'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingProblem)}
        onClose={() => setEditingProblem(null)}
        title={editingProblem ? `Notes: ${editingProblem.title}` : 'Edit Progress'}
        subtitle="Record your solution status, complexity analysis, and revision notes."
      >
        <form onSubmit={handleSaveNotes} className="space-y-4">
          <Select
            label="Practice Status"
            value={progressForm.status}
            onChange={(e) => setProgressForm((p) => ({ ...p, status: e.target.value }))}
            options={PROGRESS_STATUS_OPTIONS}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Time Complexity"
              value={progressForm.timeComplexity}
              onChange={(e) => setProgressForm((p) => ({ ...p, timeComplexity: e.target.value }))}
              placeholder="e.g., O(n log n)"
            />
            <Input
              label="Space Complexity"
              value={progressForm.spaceComplexity}
              onChange={(e) => setProgressForm((p) => ({ ...p, spaceComplexity: e.target.value }))}
              placeholder="e.g., O(n)"
            />
          </div>
          <Textarea
            label="Revision Notes"
            rows={4}
            value={progressForm.notes}
            onChange={(e) => setProgressForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Document brute force vs optimal approach, invariants, or mistakes to avoid..."
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingProblem(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingNotes}>
              {savingNotes ? 'Saving...' : 'Save Progress'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Custom Problem"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}" and its progress notes?`
            : ''
        }
        confirmLabel="Delete Problem"
        variant="danger"
      />
    </AppLayout>
  );
}
