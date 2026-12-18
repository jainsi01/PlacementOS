import mongoose from 'mongoose';
import {
  Application,
  AuditLog,
  InterviewSchedule,
  JobPosting,
  Notification,
  Resume,
  StudentProfile,
  User,
} from '../models/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { evaluateStudentEligibility } from './eligibilityService.js';

const TIER_RANK = Object.freeze({
  none: 0,
  standard: 1,
  dream: 2,
  super_dream: 3,
});

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatApplication(appDoc, jobDoc, companyDoc, interviewDoc = null) {
  const job = jobDoc || (appDoc.jobId && typeof appDoc.jobId === 'object' ? appDoc.jobId : null);
  const company =
    companyDoc || (job?.companyId && typeof job.companyId === 'object' ? job.companyId : null);

  return {
    id: String(appDoc._id),
    jobId: job?._id ? String(job._id) : String(appDoc.jobId),
    studentId: String(appDoc.studentId),
    resumeId: String(appDoc.resumeId),
    companyName: company?.name || 'Partner Company',
    tier: company?.tier || 'standard',
    roleTitle: job?.title || 'Role',
    location: job?.location || '',
    ctcDisplay: job?.ctcDisplay || '',
    status: appDoc.status,
    currentRound: appDoc.currentRound,
    resumeTitle: appDoc.resumeSnapshot?.title || 'Resume',
    resumeSnapshot: appDoc.resumeSnapshot,
    notes: appDoc.studentNotes || '',
    appliedAt: appDoc.appliedAt,
    nextInterviewAt: interviewDoc?.scheduledAt || null,
    interviewMode: interviewDoc
      ? `${interviewDoc.mode === 'online' ? 'Online' : 'In-Person'} (${interviewDoc.locationOrLink})`
      : null,
    timeline: (appDoc.statusHistory || []).map((step) => ({
      stage: step.status,
      note: step.note || '',
      date: step.timestamp,
    })),
    createdAt: appDoc.createdAt,
    updatedAt: appDoc.updatedAt,
  };
}

export async function applyToJob({ studentId, jobId, resumeId }) {
  assertDbReady();

  const [profile, job, resume] = await Promise.all([
    StudentProfile.findOne({ userId: studentId }).lean(),
    JobPosting.findById(jobId).populate('companyId', 'name tier').lean(),
    Resume.findById(resumeId).lean(),
  ]);

  if (!profile) {
    throw new NotFoundError('Student profile not found.');
  }
  if (!job || job.status === 'draft') {
    throw new NotFoundError('Job posting not found.');
  }
  if (!resume || resume.isArchived) {
    throw new NotFoundError('Resume not found.');
  }
  if (String(resume.studentId) !== String(studentId)) {
    throw new ForbiddenError('You cannot apply using another student’s resume.');
  }

  const existing = await Application.findOne({ jobId: job._id, studentId }).select('_id').lean();
  if (existing) {
    throw new ConflictError('You have already applied to this job posting.');
  }

  const eligibility = evaluateStudentEligibility({
    profile,
    job,
    companyTier: job.companyId?.tier || 'standard',
  });

  if (!eligibility.isEligible) {
    throw new ForbiddenError(eligibility.reasons[0] || 'You are not eligible for this job posting.');
  }

  let appDoc;
  try {
    appDoc = await Application.create({
      jobId: job._id,
      studentId,
      resumeId: resume._id,
      resumeSnapshot: {
        title: resume.title,
        storageKey: resume.storageKey,
        extractedTextHash: resume.extractedTextHash,
      },
      status: 'applied',
      currentRound: 'Application Review',
      statusHistory: [
        {
          status: 'applied',
          note: `Submitted with ${resume.title}`,
          changedBy: studentId,
          timestamp: new Date(),
        },
      ],
      appliedAt: new Date(),
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ConflictError('You have already applied to this job posting.');
    }
    throw error;
  }

  await Notification.create({
    recipientId: studentId,
    type: 'application_update',
    title: `Applied to ${job.companyId?.name || 'Company'}`,
    message: `Your application for ${job.title} was submitted using ${resume.title}.`,
    linkUrl: '/student/applications',
  });

  return formatApplication(appDoc, job, job.companyId);
}

export async function listMyApplications({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = { studentId };
  if (query.status) filter.status = query.status;

  const apps = await Application.find(filter)
    .populate({
      path: 'jobId',
      select: 'title location ctcDisplay companyId',
      populate: { path: 'companyId', select: 'name tier' },
    })
    .sort({ appliedAt: -1 })
    .lean();

  const searchLower = (query.q || '').trim().toLowerCase();
  const filtered = searchLower
    ? apps.filter((app) => {
        const title = (app.jobId?.title || '').toLowerCase();
        const companyName = (app.jobId?.companyId?.name || '').toLowerCase();
        return title.includes(searchLower) || companyName.includes(searchLower);
      })
    : apps;

  const total = filtered.length;
  const pageItems = filtered.slice(pagination.skip, pagination.skip + pagination.limit);

  const appIds = pageItems.map((a) => a._id);
  const upcomingInterviews = appIds.length
    ? await InterviewSchedule.find({
        applicationId: { $in: appIds },
        status: { $in: ['scheduled', 'rescheduled'] },
      })
        .sort({ scheduledAt: 1 })
        .lean()
    : [];

  const interviewMap = new Map();
  for (const iv of upcomingInterviews) {
    const key = String(iv.applicationId);
    if (!interviewMap.has(key)) {
      interviewMap.set(key, iv);
    }
  }

  return {
    data: pageItems.map((app) =>
      formatApplication(app, app.jobId, app.jobId?.companyId, interviewMap.get(String(app._id)) || null)
    ),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getMyApplicationById({ studentId, applicationId }) {
  assertDbReady();

  const app = await Application.findById(applicationId)
    .populate({
      path: 'jobId',
      select: 'title location ctcDisplay companyId',
      populate: { path: 'companyId', select: 'name tier' },
    })
    .lean();

  if (!app) {
    throw new NotFoundError('Application not found.');
  }
  if (String(app.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have access to another student’s application.');
  }

  const upcomingInterview = await InterviewSchedule.findOne({
    applicationId: app._id,
    status: { $in: ['scheduled', 'rescheduled'] },
  })
    .sort({ scheduledAt: 1 })
    .lean();

  return formatApplication(app, app.jobId, app.jobId?.companyId, upcomingInterview);
}

export async function updateApplicationNotes({ studentId, applicationId, notes }) {
  assertDbReady();

  const appDoc = await Application.findById(applicationId).populate({
    path: 'jobId',
    select: 'title location ctcDisplay companyId',
    populate: { path: 'companyId', select: 'name tier' },
  });

  if (!appDoc) {
    throw new NotFoundError('Application not found.');
  }
  if (String(appDoc.studentId) !== String(studentId)) {
    throw new ForbiddenError('You cannot modify another student’s application.');
  }

  appDoc.studentNotes = notes;
  await appDoc.save();

  return formatApplication(appDoc, appDoc.jobId, appDoc.jobId?.companyId);
}

export async function withdrawApplication({ studentId, applicationId }) {
  assertDbReady();

  const appDoc = await Application.findById(applicationId).populate({
    path: 'jobId',
    select: 'title location ctcDisplay companyId',
    populate: { path: 'companyId', select: 'name tier' },
  });

  if (!appDoc) {
    throw new NotFoundError('Application not found.');
  }
  if (String(appDoc.studentId) !== String(studentId)) {
    throw new ForbiddenError('You cannot withdraw another student’s application.');
  }

  if (['offered', 'rejected', 'withdrawn'].includes(appDoc.status)) {
    throw new BadRequestError(`Application cannot be withdrawn once status is '${appDoc.status}'.`);
  }

  appDoc.status = 'withdrawn';
  appDoc.currentRound = 'Withdrawn by Student';
  appDoc.statusHistory.push({
    status: 'withdrawn',
    note: 'Withdrawn by student',
    changedBy: studentId,
    timestamp: new Date(),
  });
  await appDoc.save();

  await InterviewSchedule.updateMany(
    { applicationId: appDoc._id, status: { $in: ['scheduled', 'rescheduled'] } },
    { $set: { status: 'cancelled' } }
  );

  return formatApplication(appDoc, appDoc.jobId, appDoc.jobId?.companyId);
}

export async function listJobApplicants({ jobId, query }) {
  assertDbReady();

  const job = await JobPosting.findById(jobId).populate('companyId', 'name tier').lean();
  if (!job) {
    throw new NotFoundError('Job posting not found.');
  }

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = { jobId: job._id };
  if (query.status) filter.status = query.status;

  const apps = await Application.find(filter).sort({ appliedAt: -1 }).lean();
  const studentIds = apps.map((a) => a.studentId);

  const [profiles, users] = studentIds.length
    ? await Promise.all([
        StudentProfile.find({ userId: { $in: studentIds } }).lean(),
        User.find({ _id: { $in: studentIds } }).select('email').lean(),
      ])
    : [[], []];

  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const searchLower = (query.q || '').trim().toLowerCase();
  const joined = apps
    .map((app) => {
      const profile = profileMap.get(String(app.studentId));
      const user = userMap.get(String(app.studentId));
      return {
        ...formatApplication(app, job, job.companyId),
        student: {
          id: String(app.studentId),
          email: user?.email || '',
          fullName: profile?.fullName || '',
          rollNumber: profile?.rollNumber || '',
          branch: profile?.branch || '',
          batchYear: profile?.batchYear || null,
          cgpa: profile?.cgpa ?? null,
          activeBacklogs: profile?.activeBacklogs ?? 0,
        },
      };
    })
    .filter((item) => {
      if (query.branch && item.student.branch !== query.branch) return false;
      if (query.minCgpa !== undefined && (item.student.cgpa ?? 0) < query.minCgpa) return false;
      if (searchLower) {
        const hay = `${item.student.fullName} ${item.student.rollNumber} ${item.student.email}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

  const total = joined.length;
  const pageItems = joined.slice(pagination.skip, pagination.skip + pagination.limit);

  return {
    data: pageItems,
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function updateApplicationsStatus({
  applicationIds,
  status,
  currentRound,
  note,
  actorId,
  ipAddress,
}) {
  assertDbReady();

  const apps = await Application.find({ _id: { $in: applicationIds } }).populate({
    path: 'jobId',
    select: 'title location ctcDisplay companyId',
    populate: { path: 'companyId', select: 'name tier' },
  });

  if (!apps.length) {
    throw new NotFoundError('No matching applications found.');
  }

  const updatedApps = [];
  const notifications = [];
  const rejectedAppIds = [];

  for (const appDoc of apps) {
    if (appDoc.status === 'withdrawn') {
      throw new BadRequestError(`Application ${appDoc._id} was withdrawn by the student and cannot be updated.`);
    }

    appDoc.status = status;
    if (currentRound) {
      appDoc.currentRound = currentRound;
    } else if (status === 'offered') {
      appDoc.currentRound = 'Offer Issued';
    } else if (status === 'rejected') {
      appDoc.currentRound = 'Process Closed';
    }

    appDoc.statusHistory.push({
      status,
      note: note || `Status updated to ${status}`,
      changedBy: actorId,
      timestamp: new Date(),
    });

    await appDoc.save();
    updatedApps.push(formatApplication(appDoc, appDoc.jobId, appDoc.jobId?.companyId));

    if (status === 'rejected') {
      rejectedAppIds.push(appDoc._id);
    }

    if (status === 'offered') {
      const companyTier = appDoc.jobId?.companyId?.tier || 'standard';
      const profile = await StudentProfile.findOne({ userId: appDoc.studentId });
      if (profile) {
        profile.placementStatus = 'placed';
        const currentRank = TIER_RANK[profile.highestOfferTier || 'none'] ?? 0;
        const newRank = TIER_RANK[companyTier] ?? 1;
        if (newRank > currentRank) {
          profile.highestOfferTier = companyTier;
        }
        await profile.save();
      }
    }

    notifications.push({
      recipientId: appDoc.studentId,
      type: 'application_update',
      title: `${appDoc.jobId?.companyId?.name || 'Drive'} Status: ${status.toUpperCase()}`,
      message: note || `Your application for ${appDoc.jobId?.title || 'the role'} moved to ${status}.`,
      linkUrl: '/student/applications',
    });
  }

  if (rejectedAppIds.length) {
    await InterviewSchedule.updateMany(
      { applicationId: { $in: rejectedAppIds }, status: { $in: ['scheduled', 'rescheduled'] } },
      { $set: { status: 'cancelled' } }
    );
  }

  if (notifications.length) {
    await Notification.insertMany(notifications);
  }

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'APPLICATION_STATUS_UPDATED',
    targetCollection: 'applications',
    targetId: applicationIds.length === 1 ? String(applicationIds[0]) : 'bulk',
    metadata: { count: updatedApps.length, status, currentRound: currentRound || '' },
    ipAddress: ipAddress || '',
  });

  return updatedApps;
}
