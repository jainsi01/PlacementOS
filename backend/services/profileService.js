import mongoose from 'mongoose';
import { Application, AuditLog, Notification, Resume, StudentProfile, User } from '../models/index.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const LOCKED_ACADEMIC_FIELDS = ['rollNumber', 'branch', 'batchYear', 'cgpa', 'activeBacklogs'];

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatStudentProfile(profileDoc, userDoc) {
  return {
    id: String(profileDoc._id),
    userId: String(profileDoc.userId),
    email: userDoc?.email || '',
    isActive: userDoc?.isActive ?? true,
    fullName: profileDoc.fullName,
    rollNumber: profileDoc.rollNumber,
    branch: profileDoc.branch,
    batchYear: profileDoc.batchYear,
    cgpa: profileDoc.cgpa,
    activeBacklogs: profileDoc.activeBacklogs,
    phone: profileDoc.phone,
    bio: profileDoc.bio,
    skills: profileDoc.skills,
    links: profileDoc.links,
    verificationStatus: profileDoc.verificationStatus,
    verificationNotes: profileDoc.verificationNotes,
    verifiedAt: profileDoc.verifiedAt,
    placementStatus: profileDoc.placementStatus,
    highestOfferTier: profileDoc.highestOfferTier,
    createdAt: profileDoc.createdAt,
    updatedAt: profileDoc.updatedAt,
  };
}

async function resolveStudentAndProfile(identifier) {
  const query = { $or: [{ userId: identifier }, { _id: identifier }] };
  const profileDoc = await StudentProfile.findOne(query);
  if (!profileDoc) {
    throw new NotFoundError('Student profile not found.');
  }
  const userDoc = await User.findById(profileDoc.userId);
  if (!userDoc) {
    throw new NotFoundError('Student user account not found.');
  }
  return { profileDoc, userDoc };
}

export async function getOwnStudentProfile(userId) {
  assertDbReady();

  const [userDoc, profileDoc] = await Promise.all([
    User.findById(userId).select('email isActive').lean(),
    StudentProfile.findOne({ userId }).lean(),
  ]);

  if (!userDoc || !profileDoc) {
    throw new NotFoundError('Student profile not found.');
  }

  return formatStudentProfile(profileDoc, userDoc);
}

export async function updateOwnStudentProfile(userId, updates) {
  assertDbReady();

  const [userDoc, profileDoc] = await Promise.all([
    User.findById(userId).select('email isActive').lean(),
    StudentProfile.findOne({ userId }),
  ]);

  if (!userDoc || !profileDoc) {
    throw new NotFoundError('Student profile not found.');
  }

  if (profileDoc.verificationStatus === 'verified') {
    const attemptedLocked = LOCKED_ACADEMIC_FIELDS.filter(
      (field) => updates[field] !== undefined && updates[field] !== profileDoc[field]
    );
    if (attemptedLocked.length > 0) {
      throw new ForbiddenError(
        `Verified academic fields cannot be modified (${attemptedLocked.join(', ')}). Contact the Placement Cell.`
      );
    }
  }

  if (updates.rollNumber && updates.rollNumber !== profileDoc.rollNumber) {
    const duplicate = await StudentProfile.findOne({
      rollNumber: updates.rollNumber,
      _id: { $ne: profileDoc._id },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw new ConflictError('A student profile with this roll number already exists.');
    }
  }

  const nonAcademicKeys = ['fullName', 'phone', 'bio', 'skills'];
  for (const key of nonAcademicKeys) {
    if (updates[key] !== undefined) {
      profileDoc[key] = updates[key];
    }
  }

  if (updates.links) {
    profileDoc.links = {
      github: updates.links.github ?? profileDoc.links?.github ?? '',
      linkedin: updates.links.linkedin ?? profileDoc.links?.linkedin ?? '',
      portfolio: updates.links.portfolio ?? profileDoc.links?.portfolio ?? '',
    };
  }

  if (profileDoc.verificationStatus !== 'verified') {
    let academicChanged = false;
    for (const field of LOCKED_ACADEMIC_FIELDS) {
      if (updates[field] !== undefined) {
        if (updates[field] !== profileDoc[field]) academicChanged = true;
        profileDoc[field] = updates[field];
      }
    }
    if (academicChanged && profileDoc.verificationStatus === 'rejected') {
      profileDoc.verificationStatus = 'pending';
    }
  }

  await profileDoc.save();
  return formatStudentProfile(profileDoc, userDoc);
}

export async function listAdminStudents(query) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};

  if (query.branch) filter.branch = query.branch;
  if (query.batchYear) filter.batchYear = query.batchYear;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.placementStatus) filter.placementStatus = query.placementStatus;
  if (query.minCgpa !== undefined) filter.cgpa = { $gte: query.minCgpa };

  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const matchingUsers = await User.find({ email: regex, role: 'student' }).select('_id').lean();
    const matchingUserIds = matchingUsers.map((u) => u._id);

    filter.$or = [
      { fullName: regex },
      { rollNumber: regex },
      ...(matchingUserIds.length ? [{ userId: { $in: matchingUserIds } }] : []),
    ];
  }

  const [profiles, total] = await Promise.all([
    StudentProfile.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    StudentProfile.countDocuments(filter),
  ]);

  const userIds = profiles.map((p) => p.userId);
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select('email isActive lastLoginAt').lean()
    : [];
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const items = profiles.map((profile) => formatStudentProfile(profile, userMap.get(String(profile.userId))));

  return {
    data: items,
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getAdminStudentDetails(studentId) {
  assertDbReady();

  const { profileDoc, userDoc } = await resolveStudentAndProfile(studentId);
  const [applicationsCount, resumesCount] = await Promise.all([
    Application.countDocuments({ studentId: userDoc._id }),
    Resume.countDocuments({ studentId: userDoc._id, isArchived: false }),
  ]);

  return {
    ...formatStudentProfile(profileDoc, userDoc),
    lastLoginAt: userDoc.lastLoginAt,
    applicationsCount,
    resumesCount,
  };
}

export async function verifyAdminStudent({ studentId, status, notes, actorId, ipAddress }) {
  assertDbReady();

  const { profileDoc, userDoc } = await resolveStudentAndProfile(studentId);
  profileDoc.verificationStatus = status;
  profileDoc.verificationNotes = notes || '';
  if (status === 'verified') {
    profileDoc.verifiedBy = actorId;
    profileDoc.verifiedAt = new Date();
  } else {
    profileDoc.verifiedBy = null;
    profileDoc.verifiedAt = null;
  }
  await profileDoc.save();

  await Promise.all([
    AuditLog.create({
      actorId,
      actorRole: 'admin',
      action: 'STUDENT_VERIFICATION_UPDATED',
      targetCollection: 'studentProfiles',
      targetId: String(profileDoc._id),
      metadata: { status, notes: notes || '' },
      ipAddress: ipAddress || '',
    }),
    Notification.create({
      recipientId: userDoc._id,
      type: 'profile_verified',
      title:
        status === 'verified'
          ? 'Academic Profile Verified'
          : status === 'rejected'
          ? 'Academic Profile Needs Correction'
          : 'Academic Verification Reset to Pending',
      message:
        status === 'verified'
          ? 'Your academic credentials have been verified by the Placement Cell.'
          : notes || `Your academic profile verification status is now ${status}.`,
      linkUrl: '/student/profile',
    }),
  ]);

  return formatStudentProfile(profileDoc, userDoc);
}

export async function overrideAdminStudentAcademic({ studentId, updates, actorId, ipAddress }) {
  assertDbReady();

  const { profileDoc, userDoc } = await resolveStudentAndProfile(studentId);

  if (updates.rollNumber && updates.rollNumber !== profileDoc.rollNumber) {
    const duplicate = await StudentProfile.findOne({
      rollNumber: updates.rollNumber,
      _id: { $ne: profileDoc._id },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw new ConflictError('A student profile with this roll number already exists.');
    }
  }

  for (const [key, val] of Object.entries(updates)) {
    if (val !== undefined) {
      profileDoc[key] = val;
    }
  }
  await profileDoc.save();

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'STUDENT_ACADEMIC_OVERRIDDEN',
    targetCollection: 'studentProfiles',
    targetId: String(profileDoc._id),
    metadata: updates,
    ipAddress: ipAddress || '',
  });

  return formatStudentProfile(profileDoc, userDoc);
}

export async function updateAdminStudentAccountStatus({ studentId, isActive, actorId, ipAddress }) {
  assertDbReady();

  const { profileDoc, userDoc } = await resolveStudentAndProfile(studentId);
  userDoc.isActive = isActive;
  if (!isActive) {
    userDoc.refreshTokenHash = null;
  }
  await userDoc.save();

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'USER_STATUS_UPDATED',
    targetCollection: 'users',
    targetId: String(userDoc._id),
    metadata: { isActive },
    ipAddress: ipAddress || '',
  });

  return formatStudentProfile(profileDoc, userDoc);
}
