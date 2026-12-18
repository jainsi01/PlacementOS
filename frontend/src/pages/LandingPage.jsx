import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  FileSearch,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';
import { Button } from '../components/Button';
import { Badge } from '../components/Badge';

const FEATURES = [
  {
    icon: Briefcase,
    title: 'Eligibility-Verified Job Drives',
    description:
      'Every campus drive evaluates CGPA, branch, active backlogs, and batch rules automatically so students apply with clarity.',
  },
  {
    icon: FileSearch,
    title: 'AI Resume & JD Matching',
    description:
      'Compare uploaded PDF resumes against specific job descriptions to uncover skill gaps and quantify impact before applying.',
  },
  {
    icon: MessageSquare,
    title: 'Structured AI Mock Interviews',
    description:
      'Practice role-specific technical and behavioral interviews with turn-by-turn follow-ups and a rubric evaluation scorecard.',
  },
  {
    icon: Code2,
    title: 'DSA & Core CS Preparation',
    description:
      'Track problem mastery across topics and companies alongside Operating Systems, DBMS, Networking, and Aptitude modules.',
  },
  {
    icon: ClipboardCheck,
    title: 'Unified Application Pipeline',
    description:
      'Follow every drive from application and assessment through shortlisted rounds and interview schedules in Table or Kanban views.',
  },
  {
    icon: BarChart3,
    title: 'Placement Cell Analytics',
    description:
      'Give university placement coordinators real-time cohort placement rates, CTC distributions, and student verification controls.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Verify Academic Profile',
    description: 'Students register with institutional credentials and receive academic verification from the placement cell.',
  },
  {
    step: '02',
    title: 'Optimize & Match Resume',
    description: 'Upload tailored PDF resumes, run ATS diagnostics, and benchmark skills against open job descriptions.',
  },
  {
    step: '03',
    title: 'Prepare & Practice',
    description: 'Close preparation gaps with daily DSA goals, Core CS checkpoints, and timed AI mock interviews.',
  },
  {
    step: '04',
    title: 'Track Through Offer',
    description: 'Apply to eligible drives, manage interview schedules, and monitor shortlist updates in real time.',
  },
];

export default function LandingPage() {
  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-line bg-hero-aura">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-dot-pattern opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-10 h-64 w-64 rounded-full bg-primary-200/40 blur-3xl animate-float-slow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-8 h-72 w-72 rounded-full bg-secondary-200/45 blur-3xl animate-float-slow"
        />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-24">
          <div className="lg:col-span-7 animate-stagger-1">
            <Badge tone="pink" dot className="mb-4">
              University Placement & Career Readiness Platform
            </Badge>
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-5xl sm:leading-[1.12]">
              One structured system for{' '}
              <span className="text-accent-blend">campus placements</span> and technical preparation.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              PlacementOS brings university placement cells and students onto a shared platform—combining
              verified eligibility drives, AI resume-to-JD diagnostics, structured mock interviews, and
              measurable DSA and Core CS tracking.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/register">
                <Button size="lg">
                  Create Student Account
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="outline" size="lg">
                  Sign In to Portal
                </Button>
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary-600" />
                Server-verified academic eligibility
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-secondary-600" />
                Gemini-powered resume & interview feedback
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary-600" />
                Dedicated Student & Admin portals
              </span>
            </div>
          </div>

          {/* Crisp Product Preview Card */}
          <div className="lg:col-span-5 animate-stagger-2">
            <div className="rounded-card border border-line bg-surface/95 p-5 shadow-elevated transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200">
              <div className="flex items-center justify-between border-b border-line pb-3.5">
                <div>
                  <p className="text-xs font-medium text-ink-muted">Live Placement Snapshot</p>
                  <p className="text-sm font-semibold text-ink">Batch 2026 Readiness Overview</p>
                </div>
                <Badge tone="blue">Active Season</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-control border border-line bg-canvas p-3.5">
                  <p className="text-xs text-ink-muted">Eligible Open Drives</p>
                  <p className="mt-1 font-display text-2xl font-bold text-ink">14</p>
                  <p className="mt-1 text-[11px] font-medium text-primary-600">5 closing this week</p>
                </div>
                <div className="rounded-control border border-secondary-100 bg-secondary-50/50 p-3.5">
                  <p className="text-xs text-ink-muted">Resume JD Match</p>
                  <p className="mt-1 font-display text-2xl font-bold text-ink">86%</p>
                  <p className="mt-1 text-[11px] font-medium text-secondary-700">Atlassian SDE-1</p>
                </div>
              </div>
              <div className="mt-4 space-y-2.5 rounded-control border border-line p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">Upcoming Round</span>
                  <Badge tone="pink">Dec 19</Badge>
                </div>
                <p className="text-xs font-medium text-ink-secondary">
                  Razorpay • Backend Engineer (Architecture Deep Dive)
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-3/4 rounded-full bg-accent-line" />
                </div>
                <div className="flex items-center justify-between text-[11px] text-ink-muted">
                  <span>Preparation Readiness</span>
                  <span className="font-semibold text-ink">75% Complete</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary-600">Core Capabilities</p>
          <h2 className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl">
            Built for real campus workflows, not disconnected tools
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
            Every workflow connects academic eligibility, targeted preparation, and placement administration.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((item, idx) => {
            const Icon = item.icon;
            const isBlue = idx % 2 === 1;
            const staggerClass =
              idx % 3 === 0
                ? 'animate-stagger-1'
                : idx % 3 === 1
                ? 'animate-stagger-2'
                : 'animate-stagger-3';
            return (
              <div
                key={item.title}
                className={`group rounded-card border border-line bg-surface p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-elevated ${staggerClass}`}
              >
                <div
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105 ${
                    isBlue
                      ? 'border-secondary-200/80 bg-secondary-50 text-secondary-600'
                      : 'border-primary-200/80 bg-primary-50 text-primary-600'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{item.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600">How It Works</p>
            <h2 className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl">
              A disciplined four-stage placement cycle
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item, idx) => {
              const isBlue = idx % 2 === 1;
              return (
                <div
                  key={item.step}
                  className="rounded-card border border-line bg-canvas p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-card"
                >
                  <span
                    className={`inline-flex rounded-md px-2.5 py-1 font-display text-xs font-bold ${
                      isBlue
                        ? 'bg-secondary-50 text-secondary-700'
                        : 'bg-primary-50 text-primary-700'
                    }`}
                  >
                    Step {item.step}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-ink">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-card border border-line bg-subtle-aura p-8 shadow-card sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-xl font-bold text-ink">Ready to explore PlacementOS?</h3>
            <p className="mt-1 text-sm text-ink-secondary">
              Sign in to preview both the Student Career Suite and Placement Admin Console.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/login">
              <Button>Open Portal Sign In</Button>
            </Link>
            <Link to="/register">
              <Button variant="secondary">Register as Student</Button>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
