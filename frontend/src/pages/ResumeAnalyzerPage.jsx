import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card } from '../components/Card';
import { Input, Select } from '../components/Input';
import { Button } from '../components/Button';
import { Badge } from '../components/Badge';
import { DonutGauge } from '../components/Charts';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { ConfirmDialog } from '../components/Modal';
import { useToast } from '../context/ToastContext';
import { listStudentJobsApi } from '../services/jobService';
import {
  analyzeResumeApi,
  deleteResumeApi,
  getAiUsageApi,
  listMyResumesApi,
  matchJobWithResumeApi,
  setDefaultResumeApi,
  uploadResumeApi,
} from '../services/aiService';

export default function ResumeAnalyzerPage() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();

  const [resumes, setResumes] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [selectedJobId, setSelectedJobId] = useState(searchParams.get('jobId') || '');
  const [resumeTitle, setResumeTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [matching, setMatching] = useState(false);
  const [actionError, setActionError] = useState('');

  const [jdMatch, setJdMatch] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    let active = true;

    Promise.all([
      listMyResumesApi({ limit: 50 }),
      listStudentJobsApi({ limit: 50 }),
      getAiUsageApi().catch(() => null),
    ])
      .then(([resData, jobsList, usageData]) => {
        if (!active) return;
        const list = Array.isArray(resData?.resumes) ? resData.resumes : [];
        setResumes(list);
        setJobs(Array.isArray(jobsList) ? jobsList : []);
        setUsage(usageData);
        setLoadError('');

        setSelectedResumeId((prev) => {
          if (prev && list.some((r) => r.id === prev)) return prev;
          return list.find((r) => r.isDefault)?.id || list[0]?.id || '';
        });

        setSelectedJobId((prev) => {
          if (prev && (jobsList || []).some((j) => j.id === prev)) return prev;
          return jobsList?.[0]?.id || '';
        });
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Failed to load resumes and open job drives.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || null,
    [resumes, selectedResumeId]
  );

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId]
  );

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type !== 'application/pdf') {
      addToast({
        title: 'Invalid file format',
        message: 'Only text-selectable PDF files are accepted.',
        variant: 'error',
      });
      return;
    }

    setActionError('');
    setUploading(true);
    try {
      const created = await uploadResumeApi(file, resumeTitle);
      setResumeTitle('');
      setSelectedResumeId(created.id);
      setJdMatch(null);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Resume uploaded',
        message: `${created.title} extracted and saved securely.`,
      });
    } catch (err) {
      setActionError(err?.message || 'Failed to upload resume PDF.');
    } finally {
      setUploading(false);
    }
  };

  const handleSetDefault = async (resumeId) => {
    try {
      await setDefaultResumeApi(resumeId);
      setRefreshTick((t) => t + 1);
      addToast({ title: 'Default updated', message: 'Primary resume updated.' });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Update failed',
        message: err?.message || 'Could not update default resume.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await deleteResumeApi(target.id);
      if (selectedResumeId === target.id) {
        setSelectedResumeId('');
        setJdMatch(null);
      }
      setRefreshTick((t) => t + 1);
      addToast({
        title: res?.archived ? 'Resume archived' : 'Resume deleted',
        message: res?.archived
          ? 'Referenced by an application, so it was archived safely.'
          : `"${target.title}" was deleted.`,
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Delete failed',
        message: err?.message || 'Could not delete resume.',
      });
    }
  };

  const handleAnalyzeResume = async (force = false) => {
    if (!selectedResumeId) return;
    setActionError('');
    setAnalyzing(true);
    try {
      const res = await analyzeResumeApi(selectedResumeId, { force });
      setRefreshTick((t) => t + 1);
      addToast({
        title: res?.cached ? 'Loaded cached analysis' : 'AI resume analysis complete',
        message: `AI Readiness Estimate: ${
          res?.resume?.aiAnalysis?.readinessScore ?? res?.resume?.aiAnalysis?.atsScore ?? '--'
        }/100`,
      });
    } catch (err) {
      setActionError(err?.message || 'Resume analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunJdMatch = async (force = false) => {
    if (!selectedResumeId || !selectedJobId) return;
    setActionError('');
    setMatching(true);
    try {
      const res = await matchJobWithResumeApi(selectedJobId, {
        resumeId: selectedResumeId,
        force,
      });
      setJdMatch(res?.match || null);
      setRefreshTick((t) => t + 1);
      addToast({
        title: res?.cached ? 'Loaded cached JD match' : 'JD match complete',
        message: `Alignment Score: ${res?.match?.matchScore ?? '--'}%`,
      });
    } catch (err) {
      setActionError(err?.message || 'Job description match failed.');
    } finally {
      setMatching(false);
    }
  };

  const analysis = activeResume?.aiAnalysis || null;
  const atsQuota = usage?.features?.resume_analysis;
  const matchQuota = usage?.features?.jd_match;

  return (
    <AppLayout>
      <PageHeader
        title="AI Resume Analyzer & JD Matcher"
        subtitle="Upload your PDF resume, review AI-estimated skill, education, and project feedback, and compare against open campus drives."
        badge={
          atsQuota ? (
            <Badge tone="blue">
              Daily Quota: {atsQuota.remaining}/{atsQuota.limit} Analysis · {matchQuota?.remaining ?? 0}/
              {matchQuota?.limit ?? 0} Match
            </Badge>
          ) : null
        }
      />

      {loadError && (
        <AlertBanner
          variant="error"
          title="Unable to load resume workspace"
          message={loadError}
          className="mb-6"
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

      {actionError && (
        <AlertBanner
          variant="error"
          title="AI / Upload Notice"
          message={actionError}
          className="mb-6"
        />
      )}

      {loading ? (
        <Card className="p-5">
          <LoadingSkeleton rows={6} />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <Card title="1. Upload & Manage Resumes" subtitle="PDF up to 5 MB, text-selectable">
              <div className="space-y-4">
                <Input
                  label="Resume Label (optional)"
                  value={resumeTitle}
                  onChange={(e) => setResumeTitle(e.target.value)}
                  placeholder="e.g., Backend SWE v3"
                />

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-card border border-dashed border-primary-300 bg-primary-50/40 px-4 py-5 text-center transition-colors hover:bg-primary-50/70">
                  <FileUp className="h-6 w-6 text-primary-600" />
                  <span className="mt-2 text-xs font-semibold text-ink">
                    {uploading ? 'Uploading & extracting text...' : 'Click to upload PDF resume'}
                  </span>
                  <span className="mt-1 text-[11px] text-ink-muted">
                    Validates %PDF header and extracts text securely
                  </span>
                  <input
                    type="file"
                    accept="application/pdf"
                    disabled={uploading}
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>

                {resumes.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="No resumes uploaded"
                    description="Upload a PDF resume above to unlock ATS analysis and JD matching."
                  />
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-ink-secondary">Your Saved Resumes</p>
                    {resumes.map((res) => {
                      const isSelected = res.id === selectedResumeId;
                      return (
                        <div
                          key={res.id}
                          onClick={() => {
                            setSelectedResumeId(res.id);
                            setJdMatch(null);
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-control border p-3 transition-colors ${
                            isSelected
                              ? 'border-primary-400 bg-primary-50/50'
                              : 'border-line bg-canvas hover:bg-surface'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-ink">
                                {res.title}
                              </span>
                              {res.isDefault && <Badge tone="blue">Default</Badge>}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                              {res.originalFilename} · {Math.round((res.fileSizeBytes || 0) / 1024)} KB
                              {res.aiAnalysis
                                ? ` · AI Score ${res.aiAnalysis.readinessScore ?? res.aiAnalysis.atsScore}`
                                : ''}
                            </p>
                          </div>
                          <div
                            className="flex shrink-0 items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!res.isDefault && (
                              <button
                                type="button"
                                onClick={() => handleSetDefault(res.id)}
                                title="Set as default resume"
                                className="rounded p-1.5 text-ink-muted hover:bg-surface hover:text-primary-600"
                              >
                                <Star className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(res)}
                              title="Delete resume"
                              className="rounded p-1.5 text-ink-muted hover:bg-surface hover:text-secondary-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeResume && (
                  <div className="flex gap-2 pt-1">
                    <Button
                      onClick={() => handleAnalyzeResume(false)}
                      loading={analyzing}
                      className="flex-1"
                    >
                      <Sparkles className="h-4 w-4" />
                      {analysis ? 'View / Refresh Analysis' : 'Analyze Resume'}
                    </Button>
                    {analysis && (
                      <Button
                        variant="outline"
                        onClick={() => handleAnalyzeResume(true)}
                        loading={analyzing}
                        title="Re-run fresh Gemini evaluation"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </Card>

            <Card title="2. Target Campus Job Match" subtitle="Compare active resume against a drive">
              <div className="space-y-4">
                <Select
                  label="Select Open Campus Drive"
                  value={selectedJobId}
                  onChange={(e) => {
                    setSelectedJobId(e.target.value);
                    setJdMatch(null);
                  }}
                  options={
                    jobs.length
                      ? jobs.map((j) => ({
                          value: j.id,
                          label: `${j.company?.name || j.companyName || 'Company'} — ${j.title}`,
                        }))
                      : [{ value: '', label: 'No open drives available' }]
                  }
                />

                {selectedJob && (
                  <div className="rounded-control border border-line bg-canvas p-3 text-xs text-ink-secondary">
                    <p className="font-semibold text-ink">{selectedJob.title}</p>
                    <p className="mt-1 line-clamp-3 text-ink-muted">{selectedJob.description}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <Button
                    onClick={() => handleRunJdMatch(false)}
                    loading={matching}
                    disabled={!selectedResumeId || !selectedJobId}
                    className="flex-1"
                  >
                    <Sparkles className="h-4 w-4" />
                    Match Resume to Job
                  </Button>
                  {jdMatch && (
                    <Button
                      variant="outline"
                      onClick={() => handleRunJdMatch(true)}
                      loading={matching}
                      title="Force fresh JD match"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {analyzing || matching ? (
              <Card title="Running Gemini AI Evaluation">
                <LoadingSkeleton rows={6} />
              </Card>
            ) : !activeResume ? (
              <EmptyState
                icon={Sparkles}
                title="Select or upload a resume"
                description="Upload your PDF resume on the left to inspect ATS feedback and run job description matching."
              />
            ) : (
              <>
                <Card
                  title="Analytical Score Summary"
                  subtitle={`Evaluated for ${activeResume.title}`}
                >
                  {!analysis && !jdMatch ? (
                    <p className="py-6 text-center text-xs text-ink-muted">
                      Click <strong>Analyze Resume</strong> or <strong>Match Resume to Job</strong> to evaluate this resume.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid gap-6 sm:grid-cols-12 sm:items-center">
                        <div className="flex items-center justify-around gap-4 sm:col-span-5">
                          <DonutGauge
                            value={analysis?.readinessScore ?? analysis?.atsScore ?? 0}
                            label="AI Readiness"
                            size={114}
                          />
                          <DonutGauge
                            value={jdMatch?.matchScore ?? 0}
                            label="JD Match"
                            size={114}
                          />
                        </div>
                        <div className="space-y-3 sm:col-span-7">
                          {analysis?.summary && (
                            <p className="text-xs leading-relaxed text-ink-secondary">
                              {analysis.summary}
                            </p>
                          )}
                          {analysis?.detectedSkills?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {analysis.detectedSkills.slice(0, 10).map((skill) => (
                                <Badge key={skill} tone="slate">
                                  {skill}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="border-t border-line pt-3 text-[11px] text-ink-muted">
                        {analysis?.scoreDisclaimer ||
                          jdMatch?.scoreDisclaimer ||
                          'AI-generated heuristic estimate for student practice only; not an official employer ATS or screening score.'}
                      </p>
                    </div>
                  )}
                </Card>

                {(analysis?.educationFeedback || analysis?.projectsFeedback || analysis?.missingKeywords?.length > 0) && (
                  <Card
                    title="Skills, Education & Projects Breakdown"
                    subtitle="Section-level feedback and missing keyword suggestions"
                  >
                    <div className="space-y-3 text-xs text-ink-secondary">
                      {analysis?.educationFeedback && (
                        <div className="rounded-control border border-line bg-canvas p-3">
                          <p className="font-semibold text-ink">Education Assessment</p>
                          <p className="mt-1 leading-relaxed">{analysis.educationFeedback}</p>
                        </div>
                      )}
                      {analysis?.projectsFeedback && (
                        <div className="rounded-control border border-line bg-canvas p-3">
                          <p className="font-semibold text-ink">Projects Assessment</p>
                          <p className="mt-1 leading-relaxed">{analysis.projectsFeedback}</p>
                        </div>
                      )}
                      {analysis?.missingKeywords?.length > 0 && (
                        <div>
                          <p className="mb-1.5 font-semibold text-ink">Missing Keywords</p>
                          <div className="flex flex-wrap gap-1.5">
                            {analysis.missingKeywords.map((kw) => (
                              <Badge key={kw} tone="pink">
                                {kw}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                )}

                {jdMatch && (
                  <div className="space-y-6">
                    {jdMatch.explanation && (
                      <Card title="Explainable Match Analysis" subtitle="Why this resume scored as estimated">
                        <p className="text-xs leading-relaxed text-ink-secondary">
                          {jdMatch.explanation}
                        </p>
                      </Card>
                    )}
                    <div className="grid gap-6 sm:grid-cols-2">
                      <Card title="Matched Skills" subtitle="Present in resume & target role">
                        <div className="flex flex-wrap gap-2">
                          {jdMatch.matchedSkills.length ? (
                            jdMatch.matchedSkills.map((skill) => (
                              <Badge key={skill} tone="blue">
                                <CheckCircle2 className="h-3 w-3" />
                                {skill}
                              </Badge>
                            ))
                          ) : (
                            <p className="text-xs text-ink-muted">No overlapping skills detected.</p>
                          )}
                        </div>
                      </Card>

                      <Card
                        title="Missing / Under-Emphasized Skills"
                        subtitle="Recommended to address or add"
                      >
                        <div className="flex flex-wrap gap-2">
                          {jdMatch.missingSkills.length ? (
                            jdMatch.missingSkills.map((skill) => (
                              <Badge key={skill} tone="pink">
                                <AlertTriangle className="h-3 w-3" />
                                {skill}
                              </Badge>
                            ))
                          ) : (
                            <p className="text-xs text-ink-muted">No critical skill gaps found.</p>
                          )}
                        </div>
                      </Card>
                    </div>
                  </div>
                )}

                {(analysis?.strengths?.length > 0 ||
                  analysis?.improvements?.length > 0 ||
                  jdMatch?.tailoringTips?.length > 0) && (
                  <Card
                    title="Actionable Feedback & Tailoring Tips"
                    subtitle="Structured Gemini recommendations"
                  >
                    <div className="space-y-4">
                      {analysis?.strengths?.length > 0 && (
                        <div>
                          <h4 className="text-xs font-semibold text-ink">Observed Strengths</h4>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                            {analysis.strengths.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {analysis?.improvements?.length > 0 && (
                        <div>
                          <h4 className="text-xs font-semibold text-ink">Actionable Improvements</h4>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                            {analysis.improvements.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {jdMatch?.tailoringTips?.length > 0 && (
                        <div>
                          <h4 className="text-xs font-semibold text-ink">Role Tailoring Tips</h4>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                            {jdMatch.tailoringTips.map((tip) => (
                              <li key={tip}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Resume"
        message={
          deleteTarget
            ? `Are you sure you want to remove "${deleteTarget.title}"? Resumes linked to submitted applications are archived instead of permanently purged.`
            : ''
        }
        confirmLabel="Remove Resume"
        variant="danger"
      />
    </AppLayout>
  );
}
