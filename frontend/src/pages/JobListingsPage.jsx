import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Calendar, MapPin, Search, ShieldAlert } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Input, Select } from '../components/Input';
import { Dropdown } from '../components/Dropdown';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { applyToJobApi } from '../services/applicationService';
import { listMyResumesApi } from '../services/aiService';
import { listStudentJobsApi } from '../services/jobService';
import { formatDate } from '../utils/formatters';

const ROLE_TYPE_LABELS = {
  full_time: 'Full-Time',
  internship: 'Internship',
  ppo: 'PPO',
};

export default function JobListingsPage() {
  const { addToast } = useToast();
  const [jobs, setJobs] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [applying, setApplying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [eligibilityFilter, setEligibilityFilter] = useState('all');
  const [selectedJob, setSelectedJob] = useState(null);

  const debouncedSearch = useDebounce(search, 250);

  useEffect(() => {
    let active = true;
    listMyResumesApi({ limit: 50 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.resumes) ? res.resumes : [];
        setResumes(list);
        const def = list.find((r) => r.isDefault) || list[0];
        if (def) setSelectedResumeId(def.id);
      })
      .catch(() => {
        // Resumes handled when opening apply dialog
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    listStudentJobsApi({
      q: debouncedSearch,
      tier: tierFilter,
      eligibility: eligibilityFilter,
      page: 1,
      limit: 50,
    })
      .then((items) => {
        if (active) {
          setJobs(items);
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
  }, [debouncedSearch, tierFilter, eligibilityFilter]);

  return (
    <AppLayout>
      <PageHeader
        title="Campus Job Listings"
        subtitle="Open drives evaluated server-side against your academic credentials and placement policy."
        badge={<Badge tone="blue">{jobs.length} Drives</Badge>}
      />

      {error && <AlertBanner variant="error" title="Could not load job listings" message={error} className="mb-5" />}

      <div className="mb-6 flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card md:flex-row md:items-center md:justify-between">
        <Input
          icon={Search}
          placeholder="Search by company, role, location, or skill..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          wrapperClassName="w-full md:max-w-md"
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <Dropdown
            label="Tier"
            value={tierFilter}
            onChange={setTierFilter}
            options={[
              { value: 'all', label: 'All Tiers' },
              { value: 'super_dream', label: 'Super Dream' },
              { value: 'dream', label: 'Dream' },
              { value: 'standard', label: 'Standard' },
            ]}
          />
          <Dropdown
            label="Eligibility"
            value={eligibilityFilter}
            onChange={setEligibilityFilter}
            options={[
              { value: 'all', label: 'All Jobs' },
              { value: 'eligible', label: 'Eligible Only' },
              { value: 'ineligible', label: 'Ineligible' },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : !jobs.length ? (
        <EmptyState
          icon={Briefcase}
          title="No matching job postings found"
          description="Try clearing your search query or switching the tier and eligibility filters."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch('');
                setTierFilter('all');
                setEligibilityFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.map((job) => {
            const elig = job.eligibilityResult || { isEligible: false, reasons: [] };
            return (
              <article
                key={job.id}
                className="flex flex-col justify-between rounded-card border border-line bg-surface p-5 shadow-card transition-colors hover:border-primary-200"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-primary-600">
                          {job.companyName}
                        </span>
                        <Badge tone={job.tier === 'super_dream' ? 'pink' : job.tier === 'dream' ? 'blue' : 'slate'}>
                          {job.tier.replace('_', ' ')}
                        </Badge>
                        <Badge tone="slate">{ROLE_TYPE_LABELS[job.roleType] || job.roleType}</Badge>
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-ink">{job.title}</h3>
                    </div>
                    <Badge tone={elig.isEligible ? 'emerald' : 'slate'} dot>
                      {elig.isEligible ? 'Eligible' : 'Ineligible'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">{job.ctcDisplay}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {job.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Due {formatDate(job.deadlineAt)}
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-ink-secondary line-clamp-2">{job.description}</p>

                  {job.requiredSkills?.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {job.requiredSkills.slice(0, 5).map((skill) => (
                        <span
                          key={skill}
                          className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  {!elig.isEligible && elig.reasons?.[0] && (
                    <div className="mt-3 flex items-start gap-2 rounded-control border border-secondary-100 bg-secondary-50/60 px-3 py-2 text-[11px] text-secondary-800">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary-600" />
                      <span>{elig.reasons[0]}</span>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-4">
                  <div className="text-[11px] text-ink-muted">
                    Min CGPA <span className="font-semibold text-ink">{Number(job.eligibility.minCgpa).toFixed(1)}</span>{' '}
                    • {job.eligibility.allowedBranches.join(', ')}
                  </div>
                  <div className="flex items-center gap-2">
                    <Link to={`/student/resume-analyzer?jobId=${job.id}`}>
                      <Button variant="ghost" size="sm">
                        Check Match
                      </Button>
                    </Link>
                    {job.hasApplied ? (
                      <Badge tone="blue" dot>
                        Applied
                      </Badge>
                    ) : (
                      <Button size="sm" onClick={() => setSelectedJob(job)}>
                        View Details
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selectedJob)}
        onClose={() => setSelectedJob(null)}
        title={selectedJob ? `${selectedJob.companyName} — ${selectedJob.title}` : ''}
        subtitle={
          selectedJob
            ? `${selectedJob.location} • ${selectedJob.ctcDisplay} • ${ROLE_TYPE_LABELS[selectedJob.roleType] || selectedJob.roleType}`
            : ''
        }
        size="lg"
        footer={
          selectedJob && (
            <>
              <Button variant="outline" onClick={() => setSelectedJob(null)}>
                Close
              </Button>
              <Link to={`/student/resume-analyzer?jobId=${selectedJob.id}`}>
                <Button variant="secondary">Check Resume Match</Button>
              </Link>
              {!selectedJob.hasApplied && selectedJob.eligibilityResult?.isEligible && (
                <Button
                  loading={applying}
                  disabled={!selectedResumeId}
                  onClick={async () => {
                    if (!selectedResumeId) return;
                    setApplying(true);
                    try {
                      await applyToJobApi({ jobId: selectedJob.id, resumeId: selectedResumeId });
                      setJobs((prev) =>
                        prev.map((j) => (j.id === selectedJob.id ? { ...j, hasApplied: true } : j))
                      );
                      setSelectedJob(null);
                      addToast({
                        title: 'Application submitted',
                        message: `Applied to ${selectedJob.companyName} — ${selectedJob.title}.`,
                      });
                    } catch (err) {
                      addToast({
                        variant: 'error',
                        title: 'Application failed',
                        message: err?.message || 'Unable to submit application.',
                      });
                    } finally {
                      setApplying(false);
                    }
                  }}
                >
                  Submit Application
                </Button>
              )}
            </>
          )
        }
      >
        {selectedJob && (
          <div className="space-y-5 text-sm">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Role Overview</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{selectedJob.description}</p>
            </div>

            <div className="grid gap-3 rounded-control border border-line bg-canvas p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-ink-muted">Eligibility Criteria</p>
                <ul className="mt-1.5 space-y-1 text-xs text-ink-secondary">
                  <li>Branches: {selectedJob.eligibility.allowedBranches.join(', ')}</li>
                  <li>Minimum CGPA: {Number(selectedJob.eligibility.minCgpa).toFixed(1)}</li>
                  <li>Max Active Backlogs: {selectedJob.eligibility.maxBacklogs}</li>
                  <li>Target Batch: {selectedJob.eligibility.targetBatches.join(', ')}</li>
                </ul>
              </div>
              <div>
                <p className="text-xs font-medium text-ink-muted">Selection Rounds</p>
                {selectedJob.rounds?.length ? (
                  <ol className="mt-1.5 list-decimal pl-4 space-y-1 text-xs text-ink-secondary">
                    {selectedJob.rounds.map((round) => (
                      <li key={`${round.order}-${round.name}`}>{round.name}</li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-1.5 text-xs text-ink-muted">Rounds to be announced by T&P.</p>
                )}
              </div>
            </div>

            {!selectedJob.eligibilityResult?.isEligible && selectedJob.eligibilityResult?.reasons?.length > 0 && (
              <AlertBanner
                variant="warning"
                title="Eligibility Check"
                message={selectedJob.eligibilityResult.reasons.join(' • ')}
              />
            )}

            {!selectedJob.hasApplied && selectedJob.eligibilityResult?.isEligible && (
              <div className="rounded-control border border-line bg-canvas p-4">
                {resumes.length > 0 ? (
                  <Select
                    label="Select Resume to Attach"
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    options={resumes.map((r) => ({
                      value: r.id,
                      label: `${r.title}${r.isDefault ? ' (Default)' : ''}`,
                    }))}
                  />
                ) : (
                  <AlertBanner
                    variant="info"
                    title="Resume Required"
                    message="Upload a PDF resume in the Resume Analyzer before applying to campus drives."
                    action={
                      <Link to="/student/resume-analyzer">
                        <Button size="sm" variant="outline">
                          Upload Resume
                        </Button>
                      </Link>
                    }
                  />
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
