import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Award, Briefcase, Building2, TrendingUp, Users } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card, StatCard } from '../components/Card';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Select } from '../components/Input';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { BarChart, ProgressBar } from '../components/Charts';
import { getAdminAnalyticsOverviewApi } from '../services/analyticsService';
import { formatRelativeTime } from '../utils/formatters';

const DEFAULT_OVERVIEW = {
  cohort: {
    totalStudents: 0,
    totalEligible: 0,
    totalPlaced: 0,
    verifiedCount: 0,
    pendingVerifications: 0,
    optedOutCount: 0,
    placementRate: 0,
  },
  ctcStats: { offersCount: 0, avgCtcLpa: 0, highestCtcLpa: 0 },
  drives: { openDrives: 0, totalDrives: 0, partnerCompanies: 0 },
  driveFunnel: {},
  monthlyOffers: [],
  branchWise: [],
  topCompanies: [],
  recentActivities: [],
};

const BRANCH_OPTIONS = [
  { label: 'All Branches', value: '' },
  { label: 'CSE', value: 'CSE' },
  { label: 'IT', value: 'IT' },
  { label: 'ECE', value: 'ECE' },
  { label: 'EEE', value: 'EEE' },
  { label: 'MECH', value: 'MECH' },
];

export default function AdminDashboardPage() {
  const [overview, setOverview] = useState(DEFAULT_OVERVIEW);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    const params = {};
    if (branchFilter) params.branch = branchFilter;

    getAdminAnalyticsOverviewApi(params)
      .then((res) => {
        if (!active) return;
        setOverview(res || DEFAULT_OVERVIEW);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err?.message || 'Unable to load placement cell analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [branchFilter, refreshTick]);

  const { cohort, ctcStats, drives, monthlyOffers, branchWise, topCompanies, recentActivities } =
    overview;

  return (
    <AppLayout>
      <PageHeader
        title="Placement Cell Overview"
        subtitle="Cohort placement velocity, company drive analytics, and verification queue."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              aria-label="Filter by branch"
              wrapperClassName="w-36"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              options={BRANCH_OPTIONS}
              className="h-8 py-1 text-xs"
            />
            <Link to="/admin/students">
              <Button variant="outline" size="sm">
                Review Verifications ({cohort.pendingVerifications})
              </Button>
            </Link>
            <Link to="/admin/jobs">
              <Button size="sm">
                Manage Drives
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        }
      />

      {errorMessage && (
        <AlertBanner
          variant="error"
          title="Unable to sync placement analytics"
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
              label="Cohort Placement Rate"
              value={`${cohort.placementRate}%`}
              helper={`${cohort.totalPlaced} of ${cohort.totalEligible} eligible placed`}
              icon={Users}
              accent="pink"
              className="animate-stagger-1"
            />
            <StatCard
              label="Average Package (CTC)"
              value={`${ctcStats.avgCtcLpa} LPA`}
              helper={`Highest offer: ${ctcStats.highestCtcLpa} LPA (${ctcStats.offersCount} offers)`}
              icon={Award}
              accent="blue"
              className="animate-stagger-2"
            />
            <StatCard
              label="Active Campus Drives"
              value={drives.openDrives}
              helper={`${drives.partnerCompanies} partner recruiters`}
              icon={Briefcase}
              accent="pink"
              className="animate-stagger-3"
            />
            <StatCard
              label="Pending Profile Verifications"
              value={cohort.pendingVerifications}
              helper={`${cohort.verifiedCount} verified student profiles`}
              icon={TrendingUp}
              accent="blue"
              className="animate-stagger-4"
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <Card
              title="Monthly Campus Offers Trend"
              subtitle="Confirmed offers logged across recent placement months"
              className="lg:col-span-6"
            >
              {monthlyOffers.some((m) => m.value > 0) ? (
                <BarChart items={monthlyOffers} accent="alternate" />
              ) : (
                <div className="py-12 text-center text-xs text-ink-muted">
                  Offer trend bars will populate as campus applications transition to Offered.
                </div>
              )}
            </Card>

            <Card
              title="Branch-Wise Placement Analytics"
              subtitle="Placed percentage across graduating departments"
              className="lg:col-span-6"
            >
              {branchWise.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No student profiles in selection"
                  description="Adjust your branch filter or wait for student registrations."
                />
              ) : (
                <div className="space-y-4 pt-1">
                  {branchWise.map((row, idx) => (
                    <ProgressBar
                      key={row.label}
                      label={`${row.label} — ${row.placed}/${row.total} students placed`}
                      value={row.pct}
                      tone={idx % 2 === 1 ? 'blue' : 'pink'}
                      height="md"
                      showValue
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <Card
              title="Partner Company Statistics"
              subtitle="Active campus recruiters and job drives"
              className="lg:col-span-7"
              action={
                <Link
                  to="/admin/jobs"
                  className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                  View all companies
                </Link>
              }
            >
              {topCompanies.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No partner companies added yet"
                  description="Register companies and publish campus drives from Job Management."
                />
              ) : (
                <div className="divide-y divide-line">
                  {topCompanies.map((comp) => (
                    <div
                      key={comp.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-primary-600">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{comp.name}</p>
                          <p className="truncate text-xs text-ink-muted">
                            {comp.industry} · {comp.location}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <Badge
                          tone={
                            comp.tier === 'super_dream'
                              ? 'pink'
                              : comp.tier === 'dream'
                              ? 'blue'
                              : 'slate'
                          }
                        >
                          {String(comp.tier || 'standard').replace('_', ' ')}
                        </Badge>
                        <span className="text-xs font-medium text-ink-secondary">
                          {comp.openJobs} open / {comp.totalJobs} drives
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Recent Placement Activities"
              subtitle="Latest audited administrative and placement actions"
              className="lg:col-span-5"
            >
              {recentActivities.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-muted">
                  No recent audited activities recorded yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {recentActivities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-3 border-b border-line pb-3 last:border-0 last:pb-0"
                    >
                      <div>
                        <p className="text-xs font-medium text-ink">{act.title}</p>
                        <p className="mt-1 text-[11px] text-ink-muted">
                          {formatRelativeTime(act.createdAt)}
                        </p>
                      </div>
                      <Badge tone={act.actorRole === 'admin' ? 'pink' : 'blue'}>
                        {act.actorRole}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </AppLayout>
  );
}
