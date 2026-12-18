import mongoose from 'mongoose';
import {
  Application,
  AuditLog,
  InterviewSchedule,
  Notification,
  StudentProfile,
} from '../models/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatInterview(doc, studentProfile = null) {
  const job = doc.jobId && typeof doc.jobId === 'object' ? doc.jobId : null;
  const company = job?.companyId && typeof job.companyId === 'object' ? job.companyId : null;

  return {
    id: String(doc._id),
    applicationId: String(doc.applicationId),
    jobId: job?._id ? String(job._id) : String(doc.jobId),
    studentId: String(doc.studentId),
    companyName: company?.name || 'Partner Company',
    roleTitle: job?.title || 'Role',
    roundName: doc.roundName,
    scheduledAt: doc.scheduledAt,
    durationMinutes: doc.durationMinutes,
    mode: doc.mode,
    locationOrLink: doc.locationOrLink,
    status: doc.status,
    prepNotes: doc.studentPrepNotes || '',
    student: studentProfile
      ? {
          fullName: studentProfile.fullName,
          rollNumber: studentProfile.rollNumber,
          branch: studentProfile.branch,
        }
      : undefined,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function assertNoOverlappingInterview({ studentId, scheduledAt, durationMinutes, excludeInterviewId }) {
  const startMs = new Date(scheduledAt).getTime();
  const endMs = startMs + durationMinutes * 60 * 1000;

  const query = {
    studentId,
    status: { $in: ['scheduled', 'rescheduled'] },
  };
  if (excludeInterviewId) {
    query._id = { $ne: excludeInterviewId };
  }

  const activeInterviews = await InterviewSchedule.find(query)
    .select('scheduledAt durationMinutes roundName')
    .lean();

  for (const existing of activeInterviews) {
    const exStart = new Date(existing.scheduledAt).getTime();
    const exEnd = exStart + (existing.durationMinutes || 45) * 60 * 1000;
    if (startMs < exEnd && endMs > exStart) {
      throw new ConflictError(
        `Time conflict with existing interview '${existing.roundName}' at ${new Date(existing.scheduledAt).toISOString()}.`
      );
    }
  }
}

export async function scheduleInterview({ payload, actorId, ipAddress }) {
  assertDbReady();

  const appDoc = await Application.findById(payload.applicationId).populate({
    path: 'jobId',
    select: 'title companyId',
    populate: { path: 'companyId', select: 'name' },
  });

  if (!appDoc) {
    throw new NotFoundError('Application not found.');
  }

  if (['withdrawn', 'rejected', 'offered'].includes(appDoc.status)) {
    throw new BadRequestError(`Cannot schedule an interview for an application with status '${appDoc.status}'.`);
  }

  if (new Date(payload.scheduledAt).getTime() <= Date.now()) {
    throw new BadRequestError('Interview scheduledAt must be in the future.');
  }

  await assertNoOverlappingInterview({
    studentId: appDoc.studentId,
    scheduledAt: payload.scheduledAt,
    durationMinutes: payload.durationMinutes,
  });

  const interviewDoc = await InterviewSchedule.create({
    applicationId: appDoc._id,
    jobId: appDoc.jobId._id,
    studentId: appDoc.studentId,
    roundName: payload.roundName,
    scheduledAt: payload.scheduledAt,
    durationMinutes: payload.durationMinutes,
    mode: payload.mode,
    locationOrLink: payload.locationOrLink,
    status: 'scheduled',
    createdBy: actorId,
  });

  if (['applied', 'shortlisted', 'assessment'].includes(appDoc.status)) {
    appDoc.status = 'interview';
  }
  appDoc.currentRound = payload.roundName;
  appDoc.statusHistory.push({
    status: 'interview',
    note: `Scheduled ${payload.roundName} (${payload.mode})`,
    changedBy: actorId,
    timestamp: new Date(),
  });
  await appDoc.save();

  await Promise.all([
    Notification.create({
      recipientId: appDoc.studentId,
      type: 'interview_scheduled',
      title: `Interview Scheduled: ${appDoc.jobId?.companyId?.name || 'Drive'}`,
      message: `${payload.roundName} for ${appDoc.jobId?.title || 'Role'} scheduled at ${new Date(payload.scheduledAt).toUTCString()}.`,
      linkUrl: '/student/applications',
    }),
    AuditLog.create({
      actorId,
      actorRole: 'admin',
      action: 'INTERVIEW_SCHEDULED',
      targetCollection: 'interviewSchedules',
      targetId: String(interviewDoc._id),
      metadata: {
        applicationId: String(appDoc._id),
        roundName: payload.roundName,
        scheduledAt: payload.scheduledAt,
      },
      ipAddress: ipAddress || '',
    }),
  ]);

  const populated = await InterviewSchedule.findById(interviewDoc._id)
    .populate({
      path: 'jobId',
      select: 'title companyId',
      populate: { path: 'companyId', select: 'name' },
    })
    .lean();

  return formatInterview(populated);
}

export async function listMyInterviews({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = { studentId };

  if (query.status) {
    filter.status = query.status;
  }

  const now = new Date();
  if (query.timeframe === 'upcoming') {
    filter.scheduledAt = { $gte: now };
  } else if (query.timeframe === 'past') {
    filter.scheduledAt = { $lt: now };
  }

  const sortOrder = query.timeframe === 'past' ? -1 : 1;

  const [items, total] = await Promise.all([
    InterviewSchedule.find(filter)
      .populate({
        path: 'jobId',
        select: 'title companyId',
        populate: { path: 'companyId', select: 'name' },
      })
      .sort({ scheduledAt: sortOrder })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    InterviewSchedule.countDocuments(filter),
  ]);

  return {
    data: items.map((doc) => formatInterview(doc)),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getMyInterviewById({ studentId, interviewId }) {
  assertDbReady();

  const doc = await InterviewSchedule.findById(interviewId)
    .populate({
      path: 'jobId',
      select: 'title companyId',
      populate: { path: 'companyId', select: 'name' },
    })
    .lean();

  if (!doc) {
    throw new NotFoundError('Interview schedule not found.');
  }
  if (String(doc.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have access to another student’s interview schedule.');
  }

  return formatInterview(doc);
}

export async function updateInterviewPrepNotes({ studentId, interviewId, prepNotes }) {
  assertDbReady();

  const doc = await InterviewSchedule.findById(interviewId).populate({
    path: 'jobId',
    select: 'title companyId',
    populate: { path: 'companyId', select: 'name' },
  });

  if (!doc) {
    throw new NotFoundError('Interview schedule not found.');
  }
  if (String(doc.studentId) !== String(studentId)) {
    throw new ForbiddenError('You cannot modify another student’s interview notes.');
  }

  doc.studentPrepNotes = prepNotes;
  await doc.save();

  return formatInterview(doc);
}

export async function listAdminInterviews(query) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};
  if (query.jobId) filter.jobId = query.jobId;
  if (query.studentId) filter.studentId = query.studentId;
  if (query.status) filter.status = query.status;

  const [items, total] = await Promise.all([
    InterviewSchedule.find(filter)
      .populate({
        path: 'jobId',
        select: 'title companyId',
        populate: { path: 'companyId', select: 'name' },
      })
      .sort({ scheduledAt: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    InterviewSchedule.countDocuments(filter),
  ]);

  const studentIds = items.map((i) => i.studentId);
  const profiles = studentIds.length
    ? await StudentProfile.find({ userId: { $in: studentIds } })
        .select('userId fullName rollNumber branch')
        .lean()
    : [];
  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));

  return {
    data: items.map((doc) => formatInterview(doc, profileMap.get(String(doc.studentId)) || null)),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function updateInterview({ interviewId, payload, actorId, ipAddress }) {
  assertDbReady();

  const doc = await InterviewSchedule.findById(interviewId).populate({
    path: 'jobId',
    select: 'title companyId',
    populate: { path: 'companyId', select: 'name' },
  });

  if (!doc) {
    throw new NotFoundError('Interview schedule not found.');
  }

  const timeChanged =
    (payload.scheduledAt && new Date(payload.scheduledAt).getTime() !== new Date(doc.scheduledAt).getTime()) ||
    (payload.durationMinutes !== undefined && payload.durationMinutes !== doc.durationMinutes);

  if (timeChanged && payload.status !== 'cancelled' && payload.status !== 'completed') {
    const nextScheduledAt = payload.scheduledAt || doc.scheduledAt;
    const nextDuration = payload.durationMinutes ?? doc.durationMinutes;

    if (new Date(nextScheduledAt).getTime() <= Date.now()) {
      throw new BadRequestError('Rescheduled interview time must be in the future.');
    }

    await assertNoOverlappingInterview({
      studentId: doc.studentId,
      scheduledAt: nextScheduledAt,
      durationMinutes: nextDuration,
      excludeInterviewId: doc._id,
    });

    if (!payload.status) {
      doc.status = 'rescheduled';
    }
  }

  const mutableFields = ['roundName', 'scheduledAt', 'durationMinutes', 'mode', 'locationOrLink', 'status'];
  for (const field of mutableFields) {
    if (payload[field] !== undefined) {
      doc[field] = payload[field];
    }
  }

  await doc.save();

  await Promise.all([
    Notification.create({
      recipientId: doc.studentId,
      type: 'interview_scheduled',
      title: `Interview ${doc.status === 'cancelled' ? 'Cancelled' : 'Updated'}: ${doc.jobId?.companyId?.name || 'Drive'}`,
      message: `${doc.roundName} status is now '${doc.status}' (${new Date(doc.scheduledAt).toUTCString()}).`,
      linkUrl: '/student/applications',
    }),
    AuditLog.create({
      actorId,
      actorRole: 'admin',
      action: 'INTERVIEW_UPDATED',
      targetCollection: 'interviewSchedules',
      targetId: String(doc._id),
      metadata: { status: doc.status, scheduledAt: doc.scheduledAt },
      ipAddress: ipAddress || '',
    }),
  ]);

  return formatInterview(doc);
}
