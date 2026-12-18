import mongoose from 'mongoose';
import { Application, AuditLog, Company, JobPosting, StudentProfile } from '../models/index.js';
import { AppError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { evaluateStudentEligibility } from './eligibilityService.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatJob(jobDoc, companyDoc, extras = {}) {
  const comp = companyDoc || (jobDoc.companyId && typeof jobDoc.companyId === 'object' ? jobDoc.companyId : null);
  return {
    id: String(jobDoc._id),
    companyId: comp?._id ? String(comp._id) : String(jobDoc.companyId),
    companyName: comp?.name || 'Partner Company',
    companyIndustry: comp?.industry || '',
    tier: comp?.tier || 'standard',
    title: jobDoc.title,
    roleType: jobDoc.roleType,
    ctcDisplay: jobDoc.ctcDisplay,
    ctcNumeric: jobDoc.ctcNumeric,
    location: jobDoc.location,
    description: jobDoc.description,
    requiredSkills: jobDoc.requiredSkills || [],
    eligibility: jobDoc.eligibility,
    rounds: (jobDoc.rounds || []).map((r) => ({ name: r.name, order: r.order })),
    deadlineAt: jobDoc.deadlineAt,
    status: jobDoc.status,
    applicantsCount: extras.applicantsCount ?? 0,
    shortlistedCount: extras.shortlistedCount ?? 0,
    eligibilityResult: extras.eligibilityResult,
    hasApplied: extras.hasApplied,
    createdAt: jobDoc.createdAt,
    updatedAt: jobDoc.updatedAt,
  };
}

async function getJobApplicationMetrics(jobIds) {
  if (!jobIds.length) return new Map();
  const rows = await Application.aggregate([
    { $match: { jobId: { $in: jobIds }, status: { $ne: 'withdrawn' } } },
    {
      $group: {
        _id: '$jobId',
        applicantsCount: { $sum: 1 },
        shortlistedCount: {
          $sum: {
            $cond: [{ $in: ['$status', ['shortlisted', 'assessment', 'interview', 'offered']] }, 1, 0],
          },
        },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

export async function listStudentJobs({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 50 });
  const profile = await StudentProfile.findOne({ userId: studentId }).lean();
  if (!profile) {
    throw new NotFoundError('Student profile not found.');
  }

  const jobFilter = { status: 'open' };
  if (query.roleType) jobFilter.roleType = query.roleType;

  if (query.tier) {
    const tierCompanies = await Company.find({ tier: query.tier }).select('_id').lean();
    jobFilter.companyId = { $in: tierCompanies.map((c) => c._id) };
  }

  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const matchingCompanies = await Company.find({ name: regex }).select('_id').lean();
    const companyIds = matchingCompanies.map((c) => c._id);
    jobFilter.$or = [
      { title: regex },
      { location: regex },
      { requiredSkills: regex },
      ...(companyIds.length ? [{ companyId: { $in: companyIds } }] : []),
    ];
  }

  const jobs = await JobPosting.find(jobFilter)
    .populate('companyId', 'name industry tier location')
    .sort({ deadlineAt: 1, createdAt: -1 })
    .lean();

  const jobIds = jobs.map((j) => j._id);
  const [metricsMap, studentApps] = await Promise.all([
    getJobApplicationMetrics(jobIds),
    jobIds.length
      ? Application.find({ studentId, jobId: { $in: jobIds }, status: { $ne: 'withdrawn' } })
          .select('jobId')
          .lean()
      : Promise.resolve([]),
  ]);

  const appliedSet = new Set(studentApps.map((a) => String(a.jobId)));

  const evaluated = jobs
    .map((job) => {
      const companyTier = job.companyId?.tier || 'standard';
      const eligibilityResult = evaluateStudentEligibility({ profile, job, companyTier });
      const metrics = metricsMap.get(String(job._id));
      return formatJob(job, job.companyId, {
        applicantsCount: metrics?.applicantsCount ?? 0,
        shortlistedCount: metrics?.shortlistedCount ?? 0,
        eligibilityResult,
        hasApplied: appliedSet.has(String(job._id)),
      });
    })
    .filter((item) => {
      if (query.eligibility === 'eligible') return item.eligibilityResult.isEligible;
      if (query.eligibility === 'ineligible') return !item.eligibilityResult.isEligible;
      return true;
    });

  const total = evaluated.length;
  const paged = evaluated.slice(pagination.skip, pagination.skip + pagination.limit);

  return {
    data: paged,
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getStudentJobById({ studentId, jobId }) {
  assertDbReady();

  const [profile, job] = await Promise.all([
    StudentProfile.findOne({ userId: studentId }).lean(),
    JobPosting.findById(jobId).populate('companyId', 'name industry tier location website').lean(),
  ]);

  if (!profile) {
    throw new NotFoundError('Student profile not found.');
  }
  if (!job || job.status === 'draft') {
    throw new NotFoundError('Job posting not found.');
  }

  const [metricsMap, existingApp] = await Promise.all([
    getJobApplicationMetrics([job._id]),
    Application.findOne({ studentId, jobId: job._id, status: { $ne: 'withdrawn' } })
      .select('_id status')
      .lean(),
  ]);

  const metrics = metricsMap.get(String(job._id));
  const eligibilityResult = evaluateStudentEligibility({
    profile,
    job,
    companyTier: job.companyId?.tier || 'standard',
  });

  return formatJob(job, job.companyId, {
    applicantsCount: metrics?.applicantsCount ?? 0,
    shortlistedCount: metrics?.shortlistedCount ?? 0,
    eligibilityResult,
    hasApplied: Boolean(existingApp),
  });
}

export async function listAdminJobs(query) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.companyId) filter.companyId = query.companyId;

  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const matchingCompanies = await Company.find({ name: regex }).select('_id').lean();
    const companyIds = matchingCompanies.map((c) => c._id);
    filter.$or = [
      { title: regex },
      { location: regex },
      ...(companyIds.length ? [{ companyId: { $in: companyIds } }] : []),
    ];
  }

  const [jobs, total] = await Promise.all([
    JobPosting.find(filter)
      .populate('companyId', 'name industry tier location')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    JobPosting.countDocuments(filter),
  ]);

  const metricsMap = await getJobApplicationMetrics(jobs.map((j) => j._id));

  return {
    data: jobs.map((job) => {
      const metrics = metricsMap.get(String(job._id));
      return formatJob(job, job.companyId, {
        applicantsCount: metrics?.applicantsCount ?? 0,
        shortlistedCount: metrics?.shortlistedCount ?? 0,
      });
    }),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getAdminJobById(jobId) {
  assertDbReady();

  const job = await JobPosting.findById(jobId).populate('companyId', 'name industry tier location').lean();
  if (!job) {
    throw new NotFoundError('Job posting not found.');
  }

  const metricsMap = await getJobApplicationMetrics([job._id]);
  const metrics = metricsMap.get(String(job._id));

  return formatJob(job, job.companyId, {
    applicantsCount: metrics?.applicantsCount ?? 0,
    shortlistedCount: metrics?.shortlistedCount ?? 0,
  });
}

export async function createJob({ payload, actorId, ipAddress }) {
  assertDbReady();

  const company = await Company.findById(payload.companyId).lean();
  if (!company) {
    throw new NotFoundError('Referenced company not found.');
  }

  const jobDoc = await JobPosting.create({
    ...payload,
    createdBy: actorId,
  });

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'JOB_CREATED',
    targetCollection: 'jobPostings',
    targetId: String(jobDoc._id),
    metadata: { title: jobDoc.title, companyId: String(company._id), status: jobDoc.status },
    ipAddress: ipAddress || '',
  });

  return formatJob(jobDoc, company, { applicantsCount: 0, shortlistedCount: 0 });
}

export async function updateJob({ jobId, payload, actorId, ipAddress }) {
  assertDbReady();

  const jobDoc = await JobPosting.findById(jobId);
  if (!jobDoc) {
    throw new NotFoundError('Job posting not found.');
  }

  let company = await Company.findById(payload.companyId || jobDoc.companyId).lean();
  if (!company) {
    throw new NotFoundError('Referenced company not found.');
  }

  const scalarFields = [
    'companyId',
    'title',
    'roleType',
    'ctcDisplay',
    'ctcNumeric',
    'location',
    'description',
    'requiredSkills',
    'rounds',
    'deadlineAt',
    'status',
  ];

  for (const field of scalarFields) {
    if (payload[field] !== undefined) {
      jobDoc[field] = payload[field];
    }
  }

  if (payload.eligibility) {
    jobDoc.eligibility = {
      allowedBranches: payload.eligibility.allowedBranches ?? jobDoc.eligibility.allowedBranches,
      minCgpa: payload.eligibility.minCgpa ?? jobDoc.eligibility.minCgpa,
      maxBacklogs: payload.eligibility.maxBacklogs ?? jobDoc.eligibility.maxBacklogs,
      targetBatches: payload.eligibility.targetBatches ?? jobDoc.eligibility.targetBatches,
      allowPlacedUpgrades: payload.eligibility.allowPlacedUpgrades ?? jobDoc.eligibility.allowPlacedUpgrades,
    };
  }

  await jobDoc.save();
  const metricsMap = await getJobApplicationMetrics([jobDoc._id]);
  const metrics = metricsMap.get(String(jobDoc._id));

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'JOB_UPDATED',
    targetCollection: 'jobPostings',
    targetId: String(jobDoc._id),
    metadata: { title: jobDoc.title },
    ipAddress: ipAddress || '',
  });

  return formatJob(jobDoc, company, {
    applicantsCount: metrics?.applicantsCount ?? 0,
    shortlistedCount: metrics?.shortlistedCount ?? 0,
  });
}

export async function updateJobStatus({ jobId, status, actorId, ipAddress }) {
  assertDbReady();

  const jobDoc = await JobPosting.findById(jobId);
  if (!jobDoc) {
    throw new NotFoundError('Job posting not found.');
  }

  const previousStatus = jobDoc.status;
  jobDoc.status = status;
  await jobDoc.save();

  const [company, metricsMap] = await Promise.all([
    Company.findById(jobDoc.companyId).lean(),
    getJobApplicationMetrics([jobDoc._id]),
  ]);
  const metrics = metricsMap.get(String(jobDoc._id));

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'JOB_STATUS_UPDATED',
    targetCollection: 'jobPostings',
    targetId: String(jobDoc._id),
    metadata: { previousStatus, status },
    ipAddress: ipAddress || '',
  });

  return formatJob(jobDoc, company, {
    applicantsCount: metrics?.applicantsCount ?? 0,
    shortlistedCount: metrics?.shortlistedCount ?? 0,
  });
}

export async function deleteJob({ jobId, actorId, ipAddress }) {
  assertDbReady();

  const jobDoc = await JobPosting.findById(jobId);
  if (!jobDoc) {
    throw new NotFoundError('Job posting not found.');
  }

  const linkedApps = await Application.countDocuments({ jobId: jobDoc._id });
  if (linkedApps > 0) {
    throw new AppError(
      'Cannot delete a job posting that already has applications. Close the drive instead.',
      409,
      'JOB_HAS_APPLICATIONS'
    );
  }

  await JobPosting.deleteOne({ _id: jobDoc._id });

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'JOB_DELETED',
    targetCollection: 'jobPostings',
    targetId: String(jobDoc._id),
    metadata: { title: jobDoc.title },
    ipAddress: ipAddress || '',
  });

  return { deleted: true, id: String(jobDoc._id) };
}
