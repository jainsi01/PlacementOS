import { useEffect, useState } from 'react';
import { Briefcase, Building2, Edit3, Plus, Search, Trash2, Users } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Input, Select, Textarea } from '../components/Input';
import { Dropdown } from '../components/Dropdown';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { DataTable } from '../components/Table';
import { ConfirmDialog, Modal } from '../components/Modal';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  createCompanyApi,
  deleteCompanyApi,
  listAdminCompaniesApi,
  updateCompanyApi,
} from '../services/companyService';
import {
  createJobApi,
  deleteJobApi,
  listAdminJobsApi,
  updateJobApi,
  updateJobStatusApi,
} from '../services/jobService';
import { formatDate } from '../utils/formatters';

const EMPTY_JOB = {
  companyId: '',
  title: '',
  roleType: 'full_time',
  location: 'Bengaluru',
  ctcDisplay: '',
  ctcNumeric: '',
  deadlineAt: '2026-12-30T23:59',
  minCgpa: '7.5',
  maxBacklogs: '0',
  branches: 'CSE, IT, ECE',
  targetBatches: '2026',
  requiredSkills: 'React.js, Node.js, SQL',
  roundsText: 'Online Coding Assessment, Technical Interview, Hiring Manager',
  description: '',
  status: 'open',
};

const EMPTY_COMPANY = {
  name: '',
  industry: '',
  tier: 'dream',
  location: '',
  website: '',
  pocName: '',
  pocEmail: '',
  description: '',
};

export default function AdminJobManagementPage() {
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('jobs');
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedSearch = useDebounce(search, 250);

  const [jobs, setJobs] = useState([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState('');
  const [jobSaving, setJobSaving] = useState(false);

  const [companies, setCompanies] = useState([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [companiesError, setCompaniesError] = useState('');
  const [companySaving, setCompanySaving] = useState(false);

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [jobForm, setJobForm] = useState(EMPTY_JOB);
  const [editingJobId, setEditingJobId] = useState(null);
  const [deleteJobTarget, setDeleteJobTarget] = useState(null);

  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [companyForm, setCompanyForm] = useState(EMPTY_COMPANY);
  const [editingCompanyId, setEditingCompanyId] = useState(null);
  const [deleteCompanyTarget, setDeleteCompanyTarget] = useState(null);

  const [applicantModalJob, setApplicantModalJob] = useState(null);

  useEffect(() => {
    let active = true;
    listAdminJobsApi({
      q: debouncedSearch,
      status: statusFilter,
      page: 1,
      limit: 50,
    })
      .then((items) => {
        if (active) {
          setJobs(items);
          setJobsError('');
        }
      })
      .catch((err) => {
        if (active) setJobsError(err.message);
      })
      .finally(() => {
        if (active) setJobsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    let active = true;
    listAdminCompaniesApi({
      q: debouncedSearch,
      tier: tierFilter,
      page: 1,
      limit: 50,
    })
      .then((items) => {
        if (active) {
          setCompanies(items);
          setCompaniesError('');
        }
      })
      .catch((err) => {
        if (active) setCompaniesError(err.message);
      })
      .finally(() => {
        if (active) setCompaniesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, tierFilter]);

  const openCreateJob = () => {
    setEditingJobId(null);
    setJobForm({ ...EMPTY_JOB, companyId: companies[0]?.id || '' });
    setJobModalOpen(true);
  };

  const openEditJob = (job) => {
    setEditingJobId(job.id);
    setJobForm({
      companyId: job.companyId,
      title: job.title,
      roleType: job.roleType || 'full_time',
      location: job.location,
      ctcDisplay: job.ctcDisplay,
      ctcNumeric: String(job.ctcNumeric ?? ''),
      deadlineAt: job.deadlineAt ? new Date(job.deadlineAt).toISOString().slice(0, 16) : '2026-12-30T23:59',
      minCgpa: String(job.eligibility?.minCgpa ?? 0),
      maxBacklogs: String(job.eligibility?.maxBacklogs ?? 0),
      branches: (job.eligibility?.allowedBranches || []).join(', '),
      targetBatches: (job.eligibility?.targetBatches || [2026]).join(', '),
      requiredSkills: (job.requiredSkills || []).join(', '),
      roundsText: (job.rounds || []).map((r) => r.name).join(', '),
      description: job.description || '',
      status: job.status || 'open',
    });
    setJobModalOpen(true);
  };

  const handleSaveJob = async (e) => {
    e.preventDefault();
    setJobSaving(true);
    try {
      const rounds = jobForm.roundsText
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean)
        .map((name, idx) => ({ name, order: idx + 1 }));

      const payload = {
        companyId: jobForm.companyId,
        title: jobForm.title.trim(),
        roleType: jobForm.roleType,
        ctcDisplay: jobForm.ctcDisplay.trim(),
        ctcNumeric: Number(jobForm.ctcNumeric) || parseFloat(jobForm.ctcDisplay) || 0,
        location: jobForm.location.trim(),
        description: jobForm.description.trim(),
        requiredSkills: jobForm.requiredSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        eligibility: {
          allowedBranches: jobForm.branches
            .split(',')
            .map((b) => b.trim().toUpperCase())
            .filter(Boolean),
          minCgpa: Number(jobForm.minCgpa) || 0,
          maxBacklogs: Number(jobForm.maxBacklogs) || 0,
          targetBatches: jobForm.targetBatches
            .split(',')
            .map((y) => Number.parseInt(y.trim(), 10))
            .filter((y) => !Number.isNaN(y)),
        },
        rounds,
        deadlineAt: new Date(jobForm.deadlineAt).toISOString(),
        status: jobForm.status,
      };

      if (editingJobId) {
        const updated = await updateJobApi(editingJobId, payload);
        setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      } else {
        const created = await createJobApi(payload);
        setJobs((prev) => [created, ...prev]);
      }

      addToast({
        title: editingJobId ? 'Job posting updated' : 'Job drive published',
        message: `${payload.title} saved successfully.`,
      });
      setJobModalOpen(false);
    } catch (err) {
      addToast({ title: 'Could not save job posting', message: err.message, variant: 'error' });
    } finally {
      setJobSaving(false);
    }
  };

  const handleToggleJobStatus = async (job) => {
    const nextStatus = job.status === 'open' ? 'closed' : 'open';
    try {
      const updated = await updateJobStatusApi(job.id, nextStatus);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      addToast({ title: 'Drive status updated', message: `${job.title} marked ${nextStatus}.` });
    } catch (err) {
      addToast({ title: 'Status update failed', message: err.message, variant: 'error' });
    }
  };

  const handleDeleteJob = async (job) => {
    try {
      await deleteJobApi(job.id);
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      addToast({ title: 'Job removed', message: `${job.title} deleted.`, variant: 'info' });
    } catch (err) {
      addToast({ title: 'Cannot delete job', message: err.message, variant: 'error' });
    }
  };

  const openCreateCompany = () => {
    setEditingCompanyId(null);
    setCompanyForm(EMPTY_COMPANY);
    setCompanyModalOpen(true);
  };

  const openEditCompany = (comp) => {
    setEditingCompanyId(comp.id);
    setCompanyForm({
      name: comp.name || '',
      industry: comp.industry || '',
      tier: comp.tier || 'standard',
      location: comp.location || '',
      website: comp.website || '',
      pocName: comp.pocName || '',
      pocEmail: comp.pocEmail || '',
      description: comp.description || '',
    });
    setCompanyModalOpen(true);
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setCompanySaving(true);
    try {
      if (editingCompanyId) {
        const updated = await updateCompanyApi(editingCompanyId, companyForm);
        setCompanies((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      } else {
        const created = await createCompanyApi(companyForm);
        setCompanies((prev) => [created, ...prev]);
      }
      addToast({
        title: editingCompanyId ? 'Company updated' : 'Company added',
        message: `${companyForm.name} saved to recruiting partners.`,
      });
      setCompanyModalOpen(false);
    } catch (err) {
      addToast({ title: 'Could not save company', message: err.message, variant: 'error' });
    } finally {
      setCompanySaving(false);
    }
  };

  const handleDeleteCompany = async (company) => {
    try {
      await deleteCompanyApi(company.id);
      setCompanies((prev) => prev.filter((c) => c.id !== company.id));
      addToast({ title: 'Company removed', message: `${company.name} has been deleted.`, variant: 'info' });
    } catch (err) {
      addToast({ title: 'Cannot delete company', message: err.message, variant: 'error' });
    }
  };

  const jobColumns = [
    {
      key: 'title',
      header: 'Role & Company',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink">{row.title}</p>
          <p className="text-xs text-ink-muted">
            {row.companyName} • {row.location}
          </p>
        </div>
      ),
    },
    {
      key: 'ctcDisplay',
      header: 'Package',
      render: (row) => <span className="font-medium text-ink">{row.ctcDisplay}</span>,
    },
    {
      key: 'eligibility',
      header: 'Eligibility Rules',
      render: (row) => (
        <div className="text-xs text-ink-secondary">
          <p>
            CGPA ≥ {Number(row.eligibility?.minCgpa ?? 0).toFixed(1)} • Backlogs ≤{' '}
            {row.eligibility?.maxBacklogs ?? 0}
          </p>
          <p className="text-[11px] text-ink-muted">{(row.eligibility?.allowedBranches || []).join(', ')}</p>
        </div>
      ),
    },
    {
      key: 'applicantsCount',
      header: 'Pipeline',
      render: (row) => (
        <button
          type="button"
          onClick={() => setApplicantModalJob(row)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:text-primary-700"
        >
          <Users className="h-3.5 w-3.5" />
          {row.applicantsCount} applied ({row.shortlistedCount} shortlisted)
        </button>
      ),
    },
    {
      key: 'deadlineAt',
      header: 'Deadline',
      render: (row) => <span className="text-xs text-ink-muted">{formatDate(row.deadlineAt)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <button type="button" onClick={() => handleToggleJobStatus(row)} title="Toggle Open/Closed">
          <Badge tone={row.status === 'open' ? 'emerald' : row.status === 'draft' ? 'blue' : 'slate'} dot>
            {row.status}
          </Badge>
        </button>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openEditJob(row)}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${row.title}`}
            onClick={() => setDeleteJobTarget(row)}
          >
            <Trash2 className="h-3.5 w-3.5 text-secondary-600" />
          </Button>
        </div>
      ),
    },
  ];

  const companyColumns = [
    {
      key: 'name',
      header: 'Company',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink">{row.name}</p>
          <p className="text-xs text-ink-muted">{row.industry || 'Technology'}</p>
        </div>
      ),
    },
    {
      key: 'tier',
      header: 'Tier',
      render: (row) => (
        <Badge tone={row.tier === 'super_dream' ? 'pink' : row.tier === 'dream' ? 'blue' : 'slate'}>
          {row.tier.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      render: (row) => <span className="text-xs text-ink-secondary">{row.location || '--'}</span>,
    },
    {
      key: 'poc',
      header: 'Recruiter POC',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-ink">{row.pocName || '--'}</p>
          <p className="text-ink-muted">{row.pocEmail || '--'}</p>
        </div>
      ),
    },
    {
      key: 'jobsCount',
      header: 'Drives',
      render: (row) => <span className="text-xs font-medium text-ink">{row.jobsCount ?? 0}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openEditCompany(row)}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${row.name}`}
            onClick={() => setDeleteCompanyTarget(row)}
          >
            <Trash2 className="h-3.5 w-3.5 text-secondary-600" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Job & Company Management"
        subtitle="Create campus job drives, configure eligibility rules, and manage partner recruiters."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={openCreateCompany}>
              <Building2 className="h-4 w-4" />
              Add Company
            </Button>
            <Button size="sm" disabled={!companies.length} onClick={openCreateJob}>
              <Plus className="h-4 w-4" />
              Create Job Posting
            </Button>
          </>
        }
      />

      {activeTab === 'jobs' && jobsError && (
        <AlertBanner variant="error" title="Could not load job postings" message={jobsError} className="mb-5" />
      )}
      {activeTab === 'companies' && companiesError && (
        <AlertBanner variant="error" title="Could not load companies" message={companiesError} className="mb-5" />
      )}

      <div className="mb-5 flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-control border border-line bg-canvas p-1">
          <button
            type="button"
            onClick={() => setActiveTab('jobs')}
            className={`rounded px-3.5 py-1.5 text-xs font-semibold ${
              activeTab === 'jobs' ? 'bg-surface text-primary-700 shadow-card' : 'text-ink-muted'
            }`}
          >
            Job Postings ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('companies')}
            className={`rounded px-3.5 py-1.5 text-xs font-semibold ${
              activeTab === 'companies' ? 'bg-surface text-secondary-700 shadow-card' : 'text-ink-muted'
            }`}
          >
            Partner Companies ({companies.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === 'jobs' ? (
            <Dropdown
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'open', label: 'Open' },
                { value: 'closed', label: 'Closed' },
                { value: 'draft', label: 'Draft' },
              ]}
            />
          ) : (
            <Dropdown
              label="Tier"
              value={tierFilter}
              onChange={setTierFilter}
              options={[
                { value: 'all', label: 'All Tiers' },
                { value: 'standard', label: 'Standard' },
                { value: 'dream', label: 'Dream' },
                { value: 'super_dream', label: 'Super Dream' },
              ]}
            />
          )}
          <Input
            icon={Search}
            placeholder={activeTab === 'jobs' ? 'Search job title or company...' : 'Search company or industry...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            wrapperClassName="w-full sm:w-64"
          />
        </div>
      </div>

      {activeTab === 'jobs' ? (
        jobsLoading ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <DataTable
            columns={jobColumns}
            rows={jobs}
            emptyState={
              <EmptyState
                icon={Briefcase}
                title="No job postings found"
                description="Add a partner company first, then create a campus job drive."
                action={
                  companies.length > 0 ? (
                    <Button size="sm" onClick={openCreateJob}>
                      Create Job Posting
                    </Button>
                  ) : (
                    <Button size="sm" onClick={openCreateCompany}>
                      Add Company
                    </Button>
                  )
                }
              />
            }
          />
        )
      ) : companiesLoading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <DataTable
          columns={companyColumns}
          rows={companies}
          emptyState={
            <EmptyState
              icon={Building2}
              title="No partner companies found"
              description="Add a recruiting partner organization to publish campus job drives."
              action={
                <Button size="sm" onClick={openCreateCompany}>
                  Add Company
                </Button>
              }
            />
          }
        />
      )}

      {/* Create/Edit Job Modal */}
      <Modal
        open={jobModalOpen}
        onClose={() => setJobModalOpen(false)}
        title={editingJobId ? 'Edit Job Posting' : 'Create Campus Job Drive'}
        subtitle="Define compensation, required skills, and automated student eligibility rules."
        size="lg"
      >
        <form onSubmit={handleSaveJob} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Company"
              value={jobForm.companyId}
              onChange={(e) => setJobForm((p) => ({ ...p, companyId: e.target.value }))}
              options={companies.map((c) => ({ value: c.id, label: c.name }))}
              required
            />
            <Input
              label="Role Title"
              required
              placeholder="e.g., Software Development Engineer I"
              value={jobForm.title}
              onChange={(e) => setJobForm((p) => ({ ...p, title: e.target.value }))}
            />
            <Select
              label="Role Type"
              value={jobForm.roleType}
              onChange={(e) => setJobForm((p) => ({ ...p, roleType: e.target.value }))}
              options={[
                { value: 'full_time', label: 'Full-Time' },
                { value: 'internship', label: 'Internship' },
                { value: 'ppo', label: 'PPO' },
              ]}
            />
            <Input
              label="CTC / Stipend Display"
              required
              placeholder="e.g., 24.0 LPA"
              value={jobForm.ctcDisplay}
              onChange={(e) => setJobForm((p) => ({ ...p, ctcDisplay: e.target.value }))}
            />
            <Input
              label="Location"
              required
              value={jobForm.location}
              onChange={(e) => setJobForm((p) => ({ ...p, location: e.target.value }))}
            />
            <Select
              label="Drive Status"
              value={jobForm.status}
              onChange={(e) => setJobForm((p) => ({ ...p, status: e.target.value }))}
              options={[
                { value: 'open', label: 'Open' },
                { value: 'draft', label: 'Draft' },
                { value: 'closed', label: 'Closed' },
              ]}
            />
            <Input
              label="Minimum CGPA"
              type="number"
              step="0.1"
              value={jobForm.minCgpa}
              onChange={(e) => setJobForm((p) => ({ ...p, minCgpa: e.target.value }))}
            />
            <Input
              label="Max Active Backlogs"
              type="number"
              min="0"
              value={jobForm.maxBacklogs}
              onChange={(e) => setJobForm((p) => ({ ...p, maxBacklogs: e.target.value }))}
            />
            <Input
              label="Application Deadline"
              type="datetime-local"
              required
              value={jobForm.deadlineAt}
              onChange={(e) => setJobForm((p) => ({ ...p, deadlineAt: e.target.value }))}
            />
            <Input
              label="Target Batches (comma-separated)"
              value={jobForm.targetBatches}
              onChange={(e) => setJobForm((p) => ({ ...p, targetBatches: e.target.value }))}
            />
          </div>

          <Input
            label="Eligible Branches (comma-separated)"
            value={jobForm.branches}
            onChange={(e) => setJobForm((p) => ({ ...p, branches: e.target.value }))}
          />
          <Input
            label="Required Skills (comma-separated)"
            value={jobForm.requiredSkills}
            onChange={(e) => setJobForm((p) => ({ ...p, requiredSkills: e.target.value }))}
          />
          <Input
            label="Selection Rounds (comma-separated)"
            value={jobForm.roundsText}
            onChange={(e) => setJobForm((p) => ({ ...p, roundsText: e.target.value }))}
          />
          <Textarea
            label="Job Description"
            rows={3}
            required
            value={jobForm.description}
            onChange={(e) => setJobForm((p) => ({ ...p, description: e.target.value }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setJobModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={jobSaving}>
              {editingJobId ? 'Save Changes' : 'Publish Job Drive'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create/Edit Company Modal */}
      <Modal
        open={companyModalOpen}
        onClose={() => setCompanyModalOpen(false)}
        title={editingCompanyId ? 'Edit Partner Company' : 'Add Recruiting Company'}
        size="md"
      >
        <form onSubmit={handleSaveCompany} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Company Name"
              required
              value={companyForm.name}
              onChange={(e) => setCompanyForm((p) => ({ ...p, name: e.target.value }))}
            />
            <Input
              label="Industry"
              value={companyForm.industry}
              onChange={(e) => setCompanyForm((p) => ({ ...p, industry: e.target.value }))}
            />
            <Select
              label="Tier"
              value={companyForm.tier}
              onChange={(e) => setCompanyForm((p) => ({ ...p, tier: e.target.value }))}
              options={[
                { value: 'standard', label: 'Standard' },
                { value: 'dream', label: 'Dream' },
                { value: 'super_dream', label: 'Super Dream' },
              ]}
            />
            <Input
              label="Primary Location"
              value={companyForm.location}
              onChange={(e) => setCompanyForm((p) => ({ ...p, location: e.target.value }))}
            />
            <Input
              label="Website URL"
              placeholder="https://company.com"
              value={companyForm.website}
              onChange={(e) => setCompanyForm((p) => ({ ...p, website: e.target.value }))}
            />
            <Input
              label="Recruiter Contact Name"
              value={companyForm.pocName}
              onChange={(e) => setCompanyForm((p) => ({ ...p, pocName: e.target.value }))}
            />
            <Input
              label="Recruiter Email"
              type="email"
              value={companyForm.pocEmail}
              onChange={(e) => setCompanyForm((p) => ({ ...p, pocEmail: e.target.value }))}
            />
          </div>
          <Textarea
            label="Company Notes / Description"
            rows={2}
            value={companyForm.description}
            onChange={(e) => setCompanyForm((p) => ({ ...p, description: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCompanyModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={companySaving}>
              Save Company
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteJobTarget)}
        onClose={() => setDeleteJobTarget(null)}
        onConfirm={() => handleDeleteJob(deleteJobTarget)}
        title="Delete Job Posting"
        message={
          deleteJobTarget
            ? `Delete ${deleteJobTarget.title} (${deleteJobTarget.companyName})? Postings with applications cannot be deleted.`
            : ''
        }
        confirmLabel="Delete Posting"
      />

      <ConfirmDialog
        open={Boolean(deleteCompanyTarget)}
        onClose={() => setDeleteCompanyTarget(null)}
        onConfirm={() => handleDeleteCompany(deleteCompanyTarget)}
        title="Delete Partner Company"
        message={
          deleteCompanyTarget
            ? `Delete ${deleteCompanyTarget.name} from PlacementOS? Companies with existing job postings cannot be deleted.`
            : ''
        }
        confirmLabel="Delete Company"
      />

      {/* Application Overview Modal */}
      <Modal
        open={Boolean(applicantModalJob)}
        onClose={() => setApplicantModalJob(null)}
        title={applicantModalJob ? `${applicantModalJob.companyName} — Application Overview` : ''}
        subtitle={applicantModalJob?.title}
        size="md"
      >
        {applicantModalJob && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-control border border-line bg-canvas p-3">
                <p className="text-ink-muted">Total Applicants</p>
                <p className="mt-1 font-display text-xl font-bold text-ink">{applicantModalJob.applicantsCount}</p>
              </div>
              <div className="rounded-control border border-line bg-canvas p-3">
                <p className="text-ink-muted">Shortlisted</p>
                <p className="mt-1 font-display text-xl font-bold text-primary-700">
                  {applicantModalJob.shortlistedCount}
                </p>
              </div>
              <div className="rounded-control border border-line bg-canvas p-3">
                <p className="text-ink-muted">Conversion</p>
                <p className="mt-1 font-display text-xl font-bold text-secondary-700">
                  {Math.round((applicantModalJob.shortlistedCount / Math.max(1, applicantModalJob.applicantsCount)) * 100)}%
                </p>
              </div>
            </div>
            <div>
              <p className="font-semibold text-ink">Configured Selection Rounds</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-ink-secondary">
                {(applicantModalJob.rounds || []).map((r) => (
                  <li key={`${r.order}-${r.name}`}>{r.name}</li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
