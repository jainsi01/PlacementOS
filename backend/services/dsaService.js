import mongoose from 'mongoose';
import { DsaProblem, UserDsaProgress } from '../models/index.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function toSlug(title) {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatProblem(problemDoc, progressDoc = null) {
  return {
    id: String(problemDoc._id),
    title: problemDoc.title,
    slug: problemDoc.slug,
    difficulty: problemDoc.difficulty,
    topics: problemDoc.topics || [],
    companyTags: problemDoc.companyTags || [],
    externalUrl: problemDoc.externalUrl || '',
    isSystemCurated: Boolean(problemDoc.isSystemCurated),
    status: progressDoc?.status || 'todo',
    notes: progressDoc?.notes || '',
    timeComplexity: progressDoc?.timeComplexity || '',
    spaceComplexity: progressDoc?.spaceComplexity || '',
    attemptsCount: progressDoc?.attemptsCount || 0,
    lastPracticedAt: progressDoc?.lastPracticedAt || null,
    createdAt: problemDoc.createdAt,
  };
}

function computeSummary(allMerged) {
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const startMs = startOfToday.getTime();

  const summary = {
    totalProblems: allMerged.length,
    solvedCount: 0,
    attemptedCount: 0,
    reviseCount: 0,
    solvedTodayCount: 0,
    byDifficulty: {
      easy: { total: 0, solved: 0 },
      medium: { total: 0, solved: 0 },
      hard: { total: 0, solved: 0 },
    },
    byTopic: [],
  };

  const topicMap = new Map();

  for (const item of allMerged) {
    if (summary.byDifficulty[item.difficulty]) {
      summary.byDifficulty[item.difficulty].total += 1;
      if (item.status === 'solved') {
        summary.byDifficulty[item.difficulty].solved += 1;
      }
    }

    if (item.status === 'solved') {
      summary.solvedCount += 1;
      if (item.lastPracticedAt && new Date(item.lastPracticedAt).getTime() >= startMs) {
        summary.solvedTodayCount += 1;
      }
    } else if (item.status === 'attempted') {
      summary.attemptedCount += 1;
    } else if (item.status === 'revise') {
      summary.reviseCount += 1;
    }

    for (const topic of item.topics || []) {
      const current = topicMap.get(topic) || { label: topic, total: 0, solved: 0 };
      current.total += 1;
      if (item.status === 'solved') current.solved += 1;
      topicMap.set(topic, current);
    }
  }

  summary.byTopic = Array.from(topicMap.values())
    .sort((a, b) => b.solved - a.solved || b.total - a.total)
    .slice(0, 8)
    .map((t) => ({ label: t.label, value: t.solved, total: t.total }));

  return summary;
}

export async function listDsaProblems({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 25, maxLimit: 100 });
  const baseFilter = {
    $or: [{ isSystemCurated: true }, { createdBy: studentId }],
  };

  const [allAccessible, progressDocs] = await Promise.all([
    DsaProblem.find(baseFilter).sort({ isSystemCurated: -1, createdAt: 1 }).lean(),
    UserDsaProgress.find({ studentId }).lean(),
  ]);

  const progressMap = new Map(progressDocs.map((p) => [String(p.problemId), p]));
  const allMerged = allAccessible.map((prob) => formatProblem(prob, progressMap.get(String(prob._id))));
  const summary = computeSummary(allMerged);

  const searchLower = (query.q || '').trim().toLowerCase();
  const topicLower = (query.topic || '').trim().toLowerCase();
  const companyLower = (query.company || '').trim().toLowerCase();

  const filtered = allMerged.filter((item) => {
    if (query.difficulty && item.difficulty !== query.difficulty) return false;
    if (query.status && item.status !== query.status) return false;
    if (topicLower && !item.topics.some((t) => t.toLowerCase().includes(topicLower))) return false;
    if (companyLower && !item.companyTags.some((c) => c.toLowerCase().includes(companyLower))) return false;
    if (searchLower) {
      const hay = `${item.title} ${item.topics.join(' ')} ${item.companyTags.join(' ')}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const paged = filtered.slice(pagination.skip, pagination.skip + pagination.limit);

  return {
    data: {
      summary,
      problems: paged,
    },
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function createCustomDsaProblem({ studentId, payload }) {
  assertDbReady();

  const slug = toSlug(payload.title);
  if (!slug) {
    throw new AppError('Problem title must contain alphanumeric characters.', 400, 'BAD_REQUEST');
  }

  const existing = await DsaProblem.findOne({ slug, createdBy: studentId }).select('_id').lean();
  if (existing) {
    throw new ConflictError(`You have already added '${payload.title}' to your custom problems.`);
  }

  const problemDoc = await DsaProblem.create({
    title: payload.title,
    slug,
    difficulty: payload.difficulty,
    topics: payload.topics,
    companyTags: payload.companyTags || [],
    externalUrl: payload.externalUrl || '',
    isSystemCurated: false,
    createdBy: studentId,
  });

  let progressDoc = null;
  if (payload.timeComplexity || payload.notes) {
    progressDoc = await UserDsaProgress.create({
      studentId,
      problemId: problemDoc._id,
      status: 'todo',
      timeComplexity: payload.timeComplexity || '',
      notes: payload.notes || '',
    });
  }

  return formatProblem(problemDoc, progressDoc);
}

export async function upsertDsaProblemProgress({ studentId, problemId, payload }) {
  assertDbReady();

  const problem = await DsaProblem.findById(problemId).lean();
  if (!problem) {
    throw new NotFoundError('DSA problem not found.');
  }

  if (!problem.isSystemCurated && String(problem.createdBy) !== String(studentId)) {
    throw new ForbiddenError('You do not have access to another student’s custom problem.');
  }

  const updateFields = {
    status: payload.status,
    lastPracticedAt: new Date(),
  };
  if (payload.notes !== undefined) updateFields.notes = payload.notes;
  if (payload.timeComplexity !== undefined) updateFields.timeComplexity = payload.timeComplexity;
  if (payload.spaceComplexity !== undefined) updateFields.spaceComplexity = payload.spaceComplexity;

  const progressDoc = await UserDsaProgress.findOneAndUpdate(
    { studentId, problemId },
    {
      $set: updateFields,
      $inc: { attemptsCount: payload.status === 'todo' ? 0 : 1 },
    },
    { returnDocument: 'after', upsert: true, runValidators: true }
  ).lean();

  return formatProblem(problem, progressDoc);
}

export async function deleteCustomDsaProblem({ studentId, problemId }) {
  assertDbReady();

  const problem = await DsaProblem.findById(problemId);
  if (!problem) {
    throw new NotFoundError('DSA problem not found.');
  }
  if (problem.isSystemCurated) {
    throw new ForbiddenError('System curated DSA problems cannot be deleted.');
  }
  if (String(problem.createdBy) !== String(studentId)) {
    throw new ForbiddenError('You cannot delete another student’s custom problem.');
  }

  await Promise.all([
    DsaProblem.deleteOne({ _id: problem._id }),
    UserDsaProgress.deleteMany({ problemId: problem._id }),
  ]);

  return { deleted: true, id: String(problem._id) };
}
