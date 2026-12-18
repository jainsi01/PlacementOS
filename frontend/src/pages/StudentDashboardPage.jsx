import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Code2,
  FileSearch,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card, StatCard } from '../components/Card';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { ProgressBar, TrendChart } from '../components/Charts';
import { useAuth } from '../context/AuthContext';
import { getStudentDashboardAnalyticsApi } from '../services/analyticsService';
import { APPLICATION_STATUS_META, formatDateTime, formatRelativeTime } from '../utils/formatters';

const DEFAULT_DASHBOARD = {
  profile: null,
  applications: {
    total: 0,
    active: 0,
    shortlistedOrInterview: 0,
    offered: 0,
    rejected: 0,
    withdrawn: 0,
    funnel: {},
    recent: [],
  },
  drives: { openCount: 0, eligibleOpenCount: 0 },
  upcomingInterviews: [],
  prep: {
    dsaSolved: 0,
    dsaTotal: 0,
    dsaRevise: 0,
    dsaPercent: 0,
    coreCompleted: 0,
    coreTotal: 0,
    corePercent: 0,
    quizAvgAccuracy: 0,
    mockAvgScore: 0,
    latestAtsScore: null,
    compositeReadiness: 0,
  },
  readinessTrend: [],
  recentNotifications: [],
};

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(DEFAULT_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;

    getStudentDashboardAnalyticsApi()
      .then((res) => {
        if (!active) return;
        setDashboard(res || DEFAULT_DASHBOARD);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err?.message || 'Unable to load dashboard analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const profile = dashboard.profile || user;
  const { applications, drives, upcomingInterviews, prep, readinessTrend, recentNotifications } =
    dashboard;

  const firstName = profile?.fullName?.split(' ')[0] || 'Student';
  const cgpaText =
    typeof profile?.cgpa === 'number' ? `CGPA ${profile.cgpa.toFixed(2)}` : 'Academic Profile';

  return (
    <AppLayout>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        subtitle={`${profile?.branch || 'Engineering'} Batch ${profile?.batchYear || ''} · ${cgpaText}`}
        actions={
          <>
            <Link to="/student/resume-analyzer">
              <Button variant="outline" size="sm">
                <FileSearch className="h-4 w-4" />
                Analyze Resume
              </Button>
            </Link>
            <Link to="/student/jobs">
              <Button size="sm">
                Browse Open Drives
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
          </>
        }
      />

      {errorMessage && (
        <AlertBanner
          variant="error"
          title="Unable to sync dashboard analytics"
          message={errorMessage}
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

      {loading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((idx) => (
              <Card key={idx} className="p-5">
                <LoadingSkeleton rows={2} />
              </Card>
            ))}
          </div>
          <Card className="p-5">
            <LoadingSkeleton rows={5} />
          </Card>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Active Applications"
              value={applications.active}
              helper={`${applications.shortlistedOrInterview} shortlisted / in interview`}
              icon={Briefcase}
              accent="pink"
              trend={`${drives.eligibleOpenCount} eligible open`}
              className="animate-stagger-1"
            />
            <StatCard
              label="Upcoming Interviews"
              value={upcomingInterviews.length}
              helper={
                upcomingInterviews[0]
                  ? `Next: ${upcomingInterviews[0].companyName}`
                  : 'No rounds scheduled'
              }
              icon={CalendarClock}
              accent="blue"
              className="animate-stagger-2"
            />
            <StatCard
              label="DSA Problems Solved"
              value={`${prep.dsaSolved}/${prep.dsaTotal}`}
              helper={`${prep.dsaPercent}% sheet completion`}
              icon={Code2}
              accent="pink"
              trend={`${prep.dsaRevise} flagged revise`}
              className="animate-stagger-3"
            />
            <StatCard
              label="Core CS & Aptitude"
              value={`${prep.corePercent}%`}
              helper={`${prep.coreCompleted} of ${prep.coreTotal} subtopics completed`}
              icon={TrendingUp}
              accent="blue"
              trend={
                prep.latestAtsScore !== null
                  ? `${prep.latestAtsScore}% AI readiness`
                  : `${prep.compositeReadiness}% readiness`
              }
              className="animate-stagger-4"
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="min-w-0 space-y-6 lg:col-span-7">
              <Card
                title="Upcoming Interviews & Assessments"
                subtitle="Confirmed rounds across active campus applications"
                action={
                  <Link
                    to="/student/applications"
                    className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                  >
                    View pipeline
                  </Link>
                }
              >
                {upcomingInterviews.length === 0 ? (
                  <EmptyState
                    icon={CalendarClock}
                    title="No upcoming interview rounds"
                    description="Scheduled technical, HR, and assessment rounds will appear here automatically."
                  />
                ) : (
                  <div className="space-y-3">
                    {upcomingInterviews.map((iv) => (
                      <div
                        key={iv.id}
                        className="flex flex-col justify-between gap-3 rounded-control border border-line bg-canvas/70 p-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink">{iv.companyName}</span>
                            <Badge tone={iv.status === 'rescheduled' ? 'amber' : 'blue'}>
                              {iv.roundName}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-ink-secondary">{iv.roleTitle}</p>
                          <p className="mt-1 text-[11px] text-ink-muted">
                            {iv.mode === 'online' ? 'Online' : 'In-person'} · {iv.locationOrLink}
                          </p>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className="text-xs font-semibold text-primary-700">
                            {formatDateTime(iv.scheduledAt)}
                          </p>
                          <Link
                            to="/student/interview-room"
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-secondary-600 hover:text-secondary-700"
                          >
                            <Sparkles className="h-3 w-3" />
                            Practice in AI Room
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card
                title="Application Pipeline Overview"
                subtitle="Recent campus applications and current evaluation stage"
                action={
                  <Link
                    to="/student/applications"
                    className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                  >
                    Open tracker
                  </Link>
                }
              >
                {applications.recent.length === 0 ? (
                  <EmptyState
                    icon={Briefcase}
                    title="No applications submitted yet"
                    description="Explore eligible campus drives and apply with your verified profile."
                    action={
                      <Link to="/student/jobs">
                        <Button size="sm" variant="outline">
                          Browse Open Drives
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="divide-y divide-line">
                    {applications.recent.map((app) => {
                      const meta = APPLICATION_STATUS_META[app.status] || {
                        label: app.status,
                        tone: 'slate',
                      };
                      return (
                        <div
                          key={app.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{app.companyName}</p>
                            <p className="truncate text-xs text-ink-muted">
                              {app.roleTitle} · {app.ctcDisplay}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <Badge tone={meta.tone} dot>
                              {meta.label}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            <div className="min-w-0 space-y-6 lg:col-span-5">
              <Card
                title="Preparation Readiness"
                subtitle="Composite progress across DSA, Core CS quizzes, and AI mocks"
                action={
                  <Link
                    to="/student/preparation"
                    className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                  >
                    Prep hub
                  </Link>
                }
              >
                {readinessTrend.length >= 2 ? (
                  <TrendChart points={readinessTrend} />
                ) : (
                  <div className="rounded-control border border-dashed border-line bg-canvas px-4 py-6 text-center">
                    <p className="font-display text-2xl font-bold text-ink">
                      {prep.compositeReadiness}%
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Complete timed quizzes, DSA problems, or AI mock interviews across multiple weeks to plot your trend.
                    </p>
                  </div>
                )}
                <div className="mt-4 space-y-3 border-t border-line pt-4">
                  <ProgressBar
                    label="DSA Problem Bank"
                    value={prep.dsaSolved}
                    max={prep.dsaTotal || 1}
                    tone="pink"
                    showValue
                  />
                  <ProgressBar
                    label="Core CS & Aptitude Syllabus"
                    value={prep.coreCompleted}
                    max={prep.coreTotal || 1}
                    tone="blue"
                    showValue
                  />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
                  <Link
                    to="/student/resume-analyzer"
                    className="flex items-center justify-center gap-1.5 rounded-control border border-primary-200 bg-primary-50/70 px-3 py-2 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-100/70"
                  >
                    <FileSearch className="h-3.5 w-3.5" />
                    Resume AI
                  </Link>
                  <Link
                    to="/student/interview-room"
                    className="flex items-center justify-center gap-1.5 rounded-control border border-secondary-200 bg-secondary-50/80 px-3 py-2 text-xs font-semibold text-secondary-700 transition-colors hover:bg-secondary-100/80"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Mock Room
                  </Link>
                </div>
              </Card>

              <Card
                title="Recent Activity & Notices"
                action={
                  <Link
                    to="/student/notifications"
                    className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                  >
                    All notices
                  </Link>
                }
              >
                {recentNotifications.length === 0 ? (
                  <div className="flex flex-col items-center py-6 text-center">
                    <Bell className="mb-2 h-5 w-5 text-ink-subtle" />
                    <p className="text-xs text-ink-muted">No recent notifications yet.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentNotifications.map((item) => (
                      <div key={item.id} className="flex items-start gap-2.5 text-xs">
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            item.isRead ? 'text-ink-subtle' : 'text-secondary-600'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-ink">{item.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-ink-muted">{item.message}</p>
                          <p className="mt-1 text-[11px] text-ink-subtle">
                            {formatRelativeTime(item.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </AppLayout>
  );
}
