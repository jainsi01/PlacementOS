import mongoose from 'mongoose';
import {
  Application,
  AuditLog,
  Company,
  DsaProblem,
  InterviewSchedule,
  JdMatch,
  JobPosting,
  MockInterviewSession,
  Notification,
  PrepModule,
  QuizAttempt,
  Resume,
  StudentProfile,
  UserDsaProgress,
  UserPrepProgress,
} from '../models/index.js';
import { AppError, NotFoundError } from '../utils/AppError.js';
import { evaluateStudentEligibility } from './eligibilityService.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

const APPLICATION_STATUSES = [
  'applied',
  'shortlisted',
  'assessment',
  'interview',
  'offered',
  'rejected',
  'withdrawn',
];

function computeCompositeReadiness({ dsaPct, prepPct, quizAvg, mockAvg, atsScore }) {
  const weights = [
    { val: dsaPct, weight: 0.3 },
    { val: prepPct, weight: 0.25 },
    { val: quizAvg, weight: 0.2 },
    { val: mockAvg, weight: 0.15 },
    { val: atsScore, weight: 0.1 },
  ].filter((item) => item.val !== null && item.val !== undefined);

  if (!weights.length) return 0;
  const totalWeight = weights.reduce((acc, w) => acc + w.weight, 0);
  const weightedSum = weights.reduce((acc, w) => acc + w.val * w.weight, 0);
  return Math.round(weightedSum / totalWeight);
}

function buildWeeklyReadinessTrend({ quizAttempts, mockSessions, dsaSolvedDocs, compositeNow }) {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const points = [];

  for (let w = 4; w >= 1; w -= 1) {
    const start = now - (w + 1) * weekMs;
    const end = now - w * weekMs;

    const quizzesInWeek = quizAttempts.filter((a) => {
      const t = new Date(a.submittedAt || a.createdAt).getTime();
      return t >= start && t < end;
    });
    const mocksInWeek = mockSessions.filter((m) => {
      const t = new Date(m.completedAt || m.createdAt).getTime();
      return t >= start && t < end && m.evaluation?.overallScore !== undefined;
    });
    const dsaInWeek = dsaSolvedDocs.filter((d) => {
      const t = new Date(d.lastPracticedAt || d.updatedAt).getTime();
      return t >= start && t < end;
    });

    if (quizzesInWeek.length || mocksInWeek.length || dsaInWeek.length) {
      const scores = [
        ...quizzesInWeek.map((q) => q.percentage),
        ...mocksInWeek.map((m) => m.evaluation.overallScore),
      ];
      const avg = scores.length
        ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length)
        : Math.min(100, dsaInWeek.length * 15);
      points.push({ label: `Wk -${w}`, value: avg });
    }
  }

  if (points.length > 0 || compositeNow > 0) {
    points.push({ label: 'Now', value: compositeNow });
  }

  return points.length >= 2 ? points : [];
}

function formatMonthLabel(year, month) {
  const date = new Date(Date.UTC(year, month - 1, 1));
  return date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
}

function formatAuditTitle(log) {
  const actionLabel = String(log.action || 'activity')
    .replace(/[._]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const target = log.targetCollection ? ` (${log.targetCollection})` : '';
  return `${actionLabel}${target}`;
}

export async function getStudentDashboardAnalytics({ studentId }) {
  assertDbReady();

  const profile = await StudentProfile.findOne({ userId: studentId }).lean();
  if (!profile) {
    throw new NotFoundError('Student profile not found.');
  }

  const now = new Date();

  const [
    applications,
    upcomingInterviews,
    openJobs,
    totalDsaProblems,
    dsaProgressDocs,
    prepModules,
    userPrepDocs,
    quizAttempts,
    mockSessions,
    resumes,
    recentNotifications,
  ] = await Promise.all([
    Application.find({ studentId })
      .sort({ appliedAt: -1 })
      .populate({
        path: 'jobId',
        select: 'title ctcDisplay location roleType companyId',
        populate: { path: 'companyId', select: 'name tier industry' },
      })
      .lean(),
    InterviewSchedule.find({
      studentId,
      status: { $in: ['scheduled', 'rescheduled'] },
      scheduledAt: { $gte: now },
    })
      .sort({ scheduledAt: 1 })
      .limit(5)
      .populate({
        path: 'jobId',
        select: 'title companyId',
        populate: { path: 'companyId', select: 'name' },
      })
      .lean(),
    JobPosting.find({ status: 'open', deadlineAt: { $gte: now } })
      .populate({ path: 'companyId', select: 'tier' })
      .lean(),
    DsaProblem.countDocuments({
      $or: [{ isSystemCurated: true }, { createdBy: studentId }],
    }),
    UserDsaProgress.find({ studentId }).select('status lastPracticedAt updatedAt').lean(),
    PrepModule.find().select('subtopics').lean(),
    UserPrepProgress.find({ studentId }).select('completedSubtopics').lean(),
    QuizAttempt.find({ studentId }).sort({ submittedAt: 1 }).select('percentage submittedAt createdAt').lean(),
    MockInterviewSession.find({ studentId, status: 'completed' })
      .sort({ completedAt: 1 })
      .select('evaluation completedAt createdAt')
      .lean(),
    Resume.find({ studentId, isArchived: false })
      .sort({ isDefault: -1, updatedAt: -1 })
      .select('aiAnalysis.atsScore isDefault')
      .lean(),
    Notification.find({ recipientId: studentId })
      .sort({ createdAt: -1 })
      .limit(4)
      .select('type title message isRead linkUrl createdAt')
      .lean(),
  ]);

  const funnel = APPLICATION_STATUSES.reduce((acc, s) => {
    acc[s] = 0;
    return acc;
  }, {});
  for (const app of applications) {
    if (funnel[app.status] !== undefined) {
      funnel[app.status] += 1;
    }
  }

  const activeCount = applications.filter(
    (a) => !['rejected', 'withdrawn'].includes(a.status)
  ).length;
  const shortlistedOrInterview =
    funnel.shortlisted + funnel.assessment + funnel.interview;

  const eligibleOpenCount = openJobs.filter((job) =>
    evaluateStudentEligibility({
      profile,
      job,
      companyTier: job.companyId?.tier || 'standard',
    }).isEligible
  ).length;

  const dsaSolvedDocs = dsaProgressDocs.filter((d) => d.status === 'solved');
  const dsaSolved = dsaSolvedDocs.length;
  const dsaRevise = dsaProgressDocs.filter((d) => d.status === 'revise').length;
  const dsaPercent = totalDsaProblems > 0 ? Math.round((dsaSolved / totalDsaProblems) * 100) : 0;

  const coreTotal = prepModules.reduce(
    (sum, m) => sum + (Array.isArray(m.subtopics) ? m.subtopics.length : 0),
    0
  );
  const coreCompleted = userPrepDocs.reduce(
    (sum, p) => sum + (Array.isArray(p.completedSubtopics) ? p.completedSubtopics.length : 0),
    0
  );
  const corePercent = coreTotal > 0 ? Math.round((coreCompleted / coreTotal) * 100) : 0;

  const quizAvgAccuracy = quizAttempts.length
    ? Math.round(quizAttempts.reduce((sum, q) => sum + (q.percentage || 0), 0) / quizAttempts.length)
    : null;

  const scoredMocks = mockSessions.filter((m) => typeof m.evaluation?.overallScore === 'number');
  const mockAvgScore = scoredMocks.length
    ? Math.round(
        scoredMocks.reduce((sum, m) => sum + m.evaluation.overallScore, 0) / scoredMocks.length
      )
    : null;

  const latestAtsScore =
    resumes.find((r) => typeof r.aiAnalysis?.atsScore === 'number')?.aiAnalysis?.atsScore ?? null;

  const compositeReadiness = computeCompositeReadiness({
    dsaPct: totalDsaProblems > 0 ? dsaPercent : null,
    prepPct: coreTotal > 0 ? corePercent : null,
    quizAvg: quizAvgAccuracy,
    mockAvg: mockAvgScore,
    atsScore: latestAtsScore,
  });

  const readinessTrend = buildWeeklyReadinessTrend({
    quizAttempts,
    mockSessions: scoredMocks,
    dsaSolvedDocs,
    compositeNow: compositeReadiness,
  });

  return {
    profile: {
      fullName: profile.fullName,
      branch: profile.branch,
      batchYear: profile.batchYear,
      cgpa: profile.cgpa,
      verificationStatus: profile.verificationStatus,
      placementStatus: profile.placementStatus,
    },
    applications: {
      total: applications.length,
      active: activeCount,
      shortlistedOrInterview,
      offered: funnel.offered,
      rejected: funnel.rejected,
      withdrawn: funnel.withdrawn,
      funnel,
      recent: applications.slice(0, 5).map((app) => ({
        id: String(app._id),
        status: app.status,
        currentRound: app.currentRound,
        appliedAt: app.appliedAt,
        roleTitle: app.jobId?.title || 'Role',
        ctcDisplay: app.jobId?.ctcDisplay || '--',
        companyName: app.jobId?.companyId?.name || 'Company',
      })),
    },
    drives: {
      openCount: openJobs.length,
      eligibleOpenCount,
    },
    upcomingInterviews: upcomingInterviews.map((iv) => ({
      id: String(iv._id),
      roundName: iv.roundName,
      scheduledAt: iv.scheduledAt,
      durationMinutes: iv.durationMinutes,
      mode: iv.mode,
      locationOrLink: iv.locationOrLink,
      status: iv.status,
      roleTitle: iv.jobId?.title || 'Interview',
      companyName: iv.jobId?.companyId?.name || 'Company',
    })),
    prep: {
      dsaSolved,
      dsaTotal: totalDsaProblems,
      dsaRevise,
      dsaPercent,
      coreCompleted,
      coreTotal,
      corePercent,
      quizAvgAccuracy: quizAvgAccuracy ?? 0,
      mockAvgScore: mockAvgScore ?? 0,
      latestAtsScore,
      compositeReadiness,
    },
    readinessTrend,
    recentNotifications: recentNotifications.map((n) => ({
      id: String(n._id),
      type: n.type,
      title: n.title,
      message: n.message,
      isRead: Boolean(n.isRead),
      linkUrl: n.linkUrl || '',
      createdAt: n.createdAt,
    })),
  };
}

export async function getStudentProgressAnalytics({ studentId, query }) {
  assertDbReady();

  const profile = await StudentProfile.findOne({ userId: studentId }).select('_id').lean();
  if (!profile) {
    throw new NotFoundError('Student profile not found.');
  }

  const days = query?.days || 90;
  const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [
    dsaProblems,
    dsaProgressDocs,
    prepModules,
    userPrepDocs,
    quizAttempts,
    mockSessions,
    jdMatches,
  ] = await Promise.all([
    DsaProblem.find({
      $or: [{ isSystemCurated: true }, { createdBy: studentId }],
    })
      .select('difficulty topics')
      .lean(),
    UserDsaProgress.find({ studentId }).select('problemId status').lean(),
    PrepModule.find().sort({ order: 1 }).lean(),
    UserPrepProgress.find({ studentId }).lean(),
    QuizAttempt.find({ studentId, submittedAt: { $gte: sinceDate } })
      .sort({ submittedAt: 1 })
      .populate({ path: 'quizId', select: 'title category' })
      .lean(),
    MockInterviewSession.find({
      studentId,
      status: 'completed',
      completedAt: { $gte: sinceDate },
    })
      .sort({ completedAt: 1 })
      .select('targetRole interviewType evaluation completedAt')
      .lean(),
    JdMatch.find({ studentId }).select('matchScore').lean(),
  ]);

  const dsaStatusMap = new Map(dsaProgressDocs.map((d) => [String(d.problemId), d.status]));
  const dsaByDifficulty = {
    easy: { total: 0, solved: 0 },
    medium: { total: 0, solved: 0 },
    hard: { total: 0, solved: 0 },
  };
  const topicMap = new Map();

  for (const prob of dsaProblems) {
    const status = dsaStatusMap.get(String(prob._id)) || 'todo';
    const isSolved = status === 'solved';

    if (dsaByDifficulty[prob.difficulty]) {
      dsaByDifficulty[prob.difficulty].total += 1;
      if (isSolved) dsaByDifficulty[prob.difficulty].solved += 1;
    }

    for (const topic of prob.topics || []) {
      const current = topicMap.get(topic) || { label: topic, solved: 0, total: 0 };
      current.total += 1;
      if (isSolved) current.solved += 1;
      topicMap.set(topic, current);
    }
  }

  const dsaByTopic = Array.from(topicMap.values()).sort(
    (a, b) => b.solved - a.solved || b.total - a.total
  );

  const prepProgressMap = new Map(userPrepDocs.map((p) => [String(p.moduleId), p]));
  const prepByModule = prepModules.map((mod) => {
    const prog = prepProgressMap.get(String(mod._id));
    const totalCount = Array.isArray(mod.subtopics) ? mod.subtopics.length : 0;
    const completedSet = new Set(prog?.completedSubtopics || []);
    const completedCount = (mod.subtopics || []).filter((s) => completedSet.has(s)).length;

    return {
      id: String(mod._id),
      category: mod.category,
      topicName: mod.topicName,
      completedCount,
      totalCount,
      completionPercent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      confidenceLevel: prog?.confidenceLevel ?? 3,
    };
  });

  const quizAccuracyTrend = quizAttempts.map((attempt, idx) => ({
    label: attempt.quizId?.title ? attempt.quizId.title.slice(0, 16) : `Quiz ${idx + 1}`,
    value: attempt.percentage,
    category: attempt.quizId?.category || null,
    submittedAt: attempt.submittedAt,
  }));

  const mockScoreTrend = mockSessions.map((session, idx) => ({
    label: session.targetRole ? session.targetRole.slice(0, 16) : `Mock ${idx + 1}`,
    value: session.evaluation?.overallScore ?? 0,
    technicalScore: session.evaluation?.technicalScore ?? 0,
    communicationScore: session.evaluation?.communicationScore ?? 0,
    problemSolvingScore: session.evaluation?.problemSolvingScore ?? 0,
    completedAt: session.completedAt,
  }));

  const jdAvgScore = jdMatches.length
    ? Math.round(jdMatches.reduce((sum, m) => sum + (m.matchScore || 0), 0) / jdMatches.length)
    : 0;

  return {
    windowDays: days,
    dsaByDifficulty,
    dsaByTopic,
    prepByModule,
    quizAccuracyTrend,
    mockScoreTrend,
    jdMatchSummary: {
      totalMatches: jdMatches.length,
      avgMatchScore: jdAvgScore,
    },
  };
}

export async function getAdminAnalyticsOverview({ query }) {
  assertDbReady();

  const months = query?.months || 6;
  const profileMatch = {};
  if (query?.batchYear) profileMatch.batchYear = query.batchYear;
  if (query?.branch) profileMatch.branch = query.branch;

  const hasCohortFilter = Object.keys(profileMatch).length > 0;
  let cohortStudentIds = null;

  if (hasCohortFilter) {
    const matchingProfiles = await StudentProfile.find(profileMatch).select('userId').lean();
    cohortStudentIds = matchingProfiles.map((p) => p.userId);
  }

  const appMatch = hasCohortFilter ? { studentId: { $in: cohortStudentIds } } : {};

  const now = new Date();
  const monthsStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));

  const [
    cohortAggregate,
    branchAggregate,
    funnelAggregate,
    ctcAggregate,
    monthlyOffersAggregate,
    openDrivesCount,
    totalDrivesCount,
    totalCompaniesCount,
    companyStatsAggregate,
    auditLogs,
  ] = await Promise.all([
    StudentProfile.aggregate([
      { $match: profileMatch },
      {
        $group: {
          _id: null,
          totalStudents: { $sum: 1 },
          verifiedCount: {
            $sum: { $cond: [{ $eq: ['$verificationStatus', 'verified'] }, 1, 0] },
          },
          pendingVerifications: {
            $sum: { $cond: [{ $eq: ['$verificationStatus', 'pending'] }, 1, 0] },
          },
          placedCount: {
            $sum: { $cond: [{ $eq: ['$placementStatus', 'placed'] }, 1, 0] },
          },
          optedOutCount: {
            $sum: { $cond: [{ $eq: ['$placementStatus', 'opted_out'] }, 1, 0] },
          },
        },
      },
    ]),
    StudentProfile.aggregate([
      { $match: profileMatch },
      {
        $group: {
          _id: '$branch',
          total: { $sum: 1 },
          placed: {
            $sum: { $cond: [{ $eq: ['$placementStatus', 'placed'] }, 1, 0] },
          },
          eligible: {
            $sum: { $cond: [{ $ne: ['$placementStatus', 'opted_out'] }, 1, 0] },
          },
        },
      },
      { $sort: { total: -1, _id: 1 } },
    ]),
    Application.aggregate([
      { $match: appMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Application.aggregate([
      { $match: { ...appMatch, status: 'offered' } },
      {
        $lookup: {
          from: 'jobPostings',
          localField: 'jobId',
          foreignField: '_id',
          as: 'job',
        },
      },
      { $unwind: '$job' },
      {
        $group: {
          _id: null,
          offersCount: { $sum: 1 },
          avgCtcLpa: { $avg: '$job.ctcNumeric' },
          highestCtcLpa: { $max: '$job.ctcNumeric' },
        },
      },
    ]),
    Application.aggregate([
      { $match: { ...appMatch, status: 'offered', updatedAt: { $gte: monthsStart } } },
      {
        $group: {
          _id: {
            year: { $year: '$updatedAt' },
            month: { $month: '$updatedAt' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    JobPosting.countDocuments({ status: 'open' }),
    JobPosting.countDocuments({}),
    Company.countDocuments({}),
    Company.aggregate([
      {
        $lookup: {
          from: 'jobPostings',
          localField: '_id',
          foreignField: 'companyId',
          as: 'jobs',
        },
      },
      {
        $addFields: {
          totalJobs: { $size: '$jobs' },
          openJobs: {
            $size: {
              $filter: {
                input: '$jobs',
                as: 'j',
                cond: { $eq: ['$$j.status', 'open'] },
              },
            },
          },
        },
      },
      { $sort: { openJobs: -1, totalJobs: -1, createdAt: -1 } },
      { $limit: 6 },
      {
        $project: {
          name: 1,
          industry: 1,
          location: 1,
          tier: 1,
          totalJobs: 1,
          openJobs: 1,
        },
      },
    ]),
    AuditLog.find().sort({ createdAt: -1 }).limit(8).lean(),
  ]);

  const cohort = cohortAggregate[0] || {
    totalStudents: 0,
    verifiedCount: 0,
    pendingVerifications: 0,
    placedCount: 0,
    optedOutCount: 0,
  };
  const totalEligible = Math.max(0, cohort.totalStudents - cohort.optedOutCount);
  const placementRate =
    totalEligible > 0 ? Math.round((cohort.placedCount / totalEligible) * 100) : 0;

  const ctcRow = ctcAggregate[0] || { offersCount: 0, avgCtcLpa: 0, highestCtcLpa: 0 };

  const driveFunnel = APPLICATION_STATUSES.reduce((acc, status) => {
    acc[status] = 0;
    return acc;
  }, {});
  for (const row of funnelAggregate) {
    if (driveFunnel[row._id] !== undefined) {
      driveFunnel[row._id] = row.count;
    }
  }

  const branchWise = branchAggregate.map((row) => {
    const denom = row.eligible > 0 ? row.eligible : row.total;
    return {
      label: row._id || 'OTHER',
      total: row.total,
      placed: row.placed,
      pct: denom > 0 ? Math.round((row.placed / denom) * 100) : 0,
    };
  });

  const monthlyMap = new Map(
    monthlyOffersAggregate.map((row) => [`${row._id.year}-${row._id.month}`, row.count])
  );
  const monthlyOffers = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const yr = d.getUTCFullYear();
    const mo = d.getUTCMonth() + 1;
    monthlyOffers.push({
      label: formatMonthLabel(yr, mo),
      value: monthlyMap.get(`${yr}-${mo}`) || 0,
    });
  }

  return {
    filters: {
      batchYear: query?.batchYear || null,
      branch: query?.branch || null,
      months,
    },
    cohort: {
      totalStudents: cohort.totalStudents,
      totalEligible,
      totalPlaced: cohort.placedCount,
      verifiedCount: cohort.verifiedCount,
      pendingVerifications: cohort.pendingVerifications,
      optedOutCount: cohort.optedOutCount,
      placementRate,
    },
    ctcStats: {
      offersCount: ctcRow.offersCount,
      avgCtcLpa: Number((ctcRow.avgCtcLpa || 0).toFixed(1)),
      highestCtcLpa: Number((ctcRow.highestCtcLpa || 0).toFixed(1)),
    },
    drives: {
      openDrives: openDrivesCount,
      totalDrives: totalDrivesCount,
      partnerCompanies: totalCompaniesCount,
    },
    driveFunnel,
    monthlyOffers,
    branchWise,
    topCompanies: companyStatsAggregate.map((c) => ({
      id: String(c._id),
      name: c.name,
      industry: c.industry || 'Technology',
      location: c.location || 'India',
      tier: c.tier,
      totalJobs: c.totalJobs,
      openJobs: c.openJobs,
    })),
    recentActivities: auditLogs.map((log) => ({
      id: String(log._id),
      action: log.action,
      title: formatAuditTitle(log),
      targetCollection: log.targetCollection,
      actorRole: log.actorRole,
      createdAt: log.createdAt,
    })),
  };
}
