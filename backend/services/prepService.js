import mongoose from 'mongoose';
import {
  DsaProblem,
  PrepModule,
  Quiz,
  QuizAttempt,
  UserDsaProgress,
  UserPrepProgress,
} from '../models/index.js';
import { AppError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const CORE_CS_CATEGORIES = ['os', 'dbms', 'cn', 'oops'];
const APTITUDE_CATEGORIES = ['quant', 'logical', 'verbal'];

const CATEGORY_LABELS = {
  os: 'Operating Systems',
  dbms: 'DBMS & SQL',
  cn: 'Computer Networks',
  oops: 'Object-Oriented Programming',
  quant: 'Quantitative Aptitude',
  logical: 'Logical Reasoning',
  verbal: 'Verbal Ability',
};

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function getGroupName(category) {
  return CORE_CS_CATEGORIES.includes(category) ? 'Core CS' : 'Aptitude';
}

function getGroupKey(category) {
  return CORE_CS_CATEGORIES.includes(category) ? 'core_cs' : 'aptitude';
}

function formatPrepModule(moduleDoc, progressDoc = null) {
  const subtopics = Array.isArray(moduleDoc.subtopics) ? moduleDoc.subtopics : [];
  const completedSet = new Set(progressDoc?.completedSubtopics || []);
  const completedSubtopics = subtopics.filter((topic) => completedSet.has(topic));
  const nextSubtopic = subtopics.find((topic) => !completedSet.has(topic)) || null;
  const totalCount = subtopics.length;
  const completedCount = completedSubtopics.length;

  return {
    id: String(moduleDoc._id),
    category: moduleDoc.category,
    categoryLabel: CATEGORY_LABELS[moduleDoc.category] || moduleDoc.category.toUpperCase(),
    group: getGroupName(moduleDoc.category),
    groupKey: getGroupKey(moduleDoc.category),
    topicName: moduleDoc.topicName,
    subtopics,
    completedSubtopics,
    completedCount,
    totalCount,
    completionPercent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
    nextSubtopic,
    confidenceLevel: progressDoc?.confidenceLevel ?? 3,
    order: moduleDoc.order ?? 1,
    updatedAt: progressDoc?.updatedAt || moduleDoc.updatedAt,
  };
}

function computeGroupStats(modules) {
  let completedSubtopics = 0;
  let totalSubtopics = 0;
  let confidenceSum = 0;

  for (const mod of modules) {
    completedSubtopics += mod.completedCount;
    totalSubtopics += mod.totalCount;
    confidenceSum += mod.confidenceLevel;
  }

  return {
    moduleCount: modules.length,
    completedSubtopics,
    totalSubtopics,
    completionPercent:
      totalSubtopics > 0 ? Math.round((completedSubtopics / totalSubtopics) * 100) : 0,
    avgConfidence:
      modules.length > 0 ? Number((confidenceSum / modules.length).toFixed(1)) : 0,
  };
}

export async function listPrepModules({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 25, maxLimit: 100 });

  const [moduleDocs, progressDocs, totalDsaProblems, solvedDsaCount, publishedQuizzesCount, attempts] =
    await Promise.all([
      PrepModule.find().sort({ order: 1, category: 1, topicName: 1 }).lean(),
      UserPrepProgress.find({ studentId }).lean(),
      DsaProblem.countDocuments({
        $or: [{ isSystemCurated: true }, { createdBy: studentId }],
      }),
      UserDsaProgress.countDocuments({ studentId, status: 'solved' }),
      Quiz.countDocuments({ isPublished: true }),
      QuizAttempt.find({ studentId }).select('quizId percentage').lean(),
    ]);

  const progressMap = new Map(progressDocs.map((doc) => [String(doc.moduleId), doc]));
  const allFormatted = moduleDocs.map((mod) =>
    formatPrepModule(mod, progressMap.get(String(mod._id)))
  );

  const coreCsModules = allFormatted.filter((m) => m.groupKey === 'core_cs');
  const aptitudeModules = allFormatted.filter((m) => m.groupKey === 'aptitude');

  const uniqueAttemptedQuizzes = new Set(attempts.map((a) => String(a.quizId))).size;
  const avgAccuracy =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + (a.percentage || 0), 0) / attempts.length)
      : 0;

  const summary = {
    dsa: {
      totalProblems: totalDsaProblems,
      solvedCount: solvedDsaCount,
      masteryPercent:
        totalDsaProblems > 0 ? Math.round((solvedDsaCount / totalDsaProblems) * 100) : 0,
    },
    coreCs: computeGroupStats(coreCsModules),
    aptitude: computeGroupStats(aptitudeModules),
    quizzes: {
      totalPublished: publishedQuizzesCount,
      attemptedQuizzes: uniqueAttemptedQuizzes,
      totalAttempts: attempts.length,
      avgAccuracy,
    },
  };

  let filtered = allFormatted;
  if (query.category) {
    filtered = filtered.filter((m) => m.category === query.category);
  }
  if (query.group) {
    filtered = filtered.filter((m) => m.groupKey === query.group);
  }
  if (query.q) {
    const term = query.q.toLowerCase();
    filtered = filtered.filter(
      (m) =>
        m.topicName.toLowerCase().includes(term) ||
        m.categoryLabel.toLowerCase().includes(term) ||
        m.subtopics.some((s) => s.toLowerCase().includes(term))
    );
  }

  const total = filtered.length;
  const pagedModules = filtered.slice(pagination.skip, pagination.skip + pagination.limit);

  return {
    summary,
    modules: pagedModules,
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function updatePrepModuleProgress({ studentId, moduleId, payload }) {
  assertDbReady();

  const moduleDoc = await PrepModule.findById(moduleId).lean();
  if (!moduleDoc) {
    throw new NotFoundError('Preparation module not found.');
  }

  const allowedSubtopics = new Set(moduleDoc.subtopics || []);
  const invalidSubtopics = payload.completedSubtopics.filter((item) => !allowedSubtopics.has(item));
  if (invalidSubtopics.length > 0) {
    throw new AppError(
      `Invalid subtopic(s) for module '${moduleDoc.topicName}': ${invalidSubtopics.join(', ')}`,
      400,
      'INVALID_SUBTOPIC'
    );
  }

  const requestedSet = new Set(payload.completedSubtopics);
  const canonicalCompleted = (moduleDoc.subtopics || []).filter((item) => requestedSet.has(item));

  const updateFields = {
    completedSubtopics: canonicalCompleted,
  };
  if (payload.confidenceLevel !== undefined) {
    updateFields.confidenceLevel = payload.confidenceLevel;
  }

  const progressDoc = await UserPrepProgress.findOneAndUpdate(
    { studentId, moduleId },
    { $set: updateFields },
    { returnDocument: 'after', upsert: true, runValidators: true }
  ).lean();

  return formatPrepModule(moduleDoc, progressDoc);
}

export async function listQuizzes({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 25, maxLimit: 100 });
  const filter = { isPublished: true };

  if (query.category) {
    filter.category = query.category;
  } else if (query.group === 'core_cs') {
    filter.category = { $in: CORE_CS_CATEGORIES };
  } else if (query.group === 'aptitude') {
    filter.category = { $in: APTITUDE_CATEGORIES };
  }

  if (query.difficulty) {
    filter.difficulty = query.difficulty;
  }

  const [total, quizDocs, attempts] = await Promise.all([
    Quiz.countDocuments(filter),
    Quiz.find(filter)
      .select('title category difficulty durationSec questions.prompt createdAt')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    QuizAttempt.find({ studentId })
      .sort({ submittedAt: -1 })
      .select('quizId score totalQuestions percentage timeTakenSec submittedAt')
      .lean(),
  ]);

  const attemptsByQuiz = new Map();
  for (const attempt of attempts) {
    const key = String(attempt.quizId);
    const list = attemptsByQuiz.get(key) || [];
    list.push(attempt);
    attemptsByQuiz.set(key, list);
  }

  const quizzes = quizDocs.map((quiz) => {
    const quizAttempts = attemptsByQuiz.get(String(quiz._id)) || [];
    const bestPercentage = quizAttempts.length
      ? Math.max(...quizAttempts.map((a) => a.percentage || 0))
      : null;
    const latest = quizAttempts[0] || null;

    return {
      id: String(quiz._id),
      title: quiz.title,
      category: quiz.category,
      categoryLabel: CATEGORY_LABELS[quiz.category] || quiz.category.toUpperCase(),
      group: getGroupName(quiz.category),
      groupKey: getGroupKey(quiz.category),
      difficulty: quiz.difficulty,
      durationSec: quiz.durationSec,
      questionCount: Array.isArray(quiz.questions) ? quiz.questions.length : 0,
      attemptsCount: quizAttempts.length,
      bestPercentage,
      lastPercentage: latest ? latest.percentage : null,
      lastAttemptAt: latest ? latest.submittedAt : null,
    };
  });

  const quizTitleIds = [...new Set(attempts.slice(0, 5).map((a) => a.quizId))];
  const recentQuizDocs = quizTitleIds.length
    ? await Quiz.find({ _id: { $in: quizTitleIds } }).select('title category').lean()
    : [];
  const quizMetaMap = new Map(recentQuizDocs.map((q) => [String(q._id), q]));

  const recentAttempts = attempts.slice(0, 5).map((attempt) => {
    const qMeta = quizMetaMap.get(String(attempt.quizId));
    return {
      id: String(attempt._id),
      quizId: String(attempt.quizId),
      quizTitle: qMeta?.title || 'Practice Quiz',
      category: qMeta?.category || null,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      percentage: attempt.percentage,
      timeTakenSec: attempt.timeTakenSec,
      submittedAt: attempt.submittedAt,
    };
  });

  return {
    quizzes,
    recentAttempts,
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getQuizForAttempt({ quizId }) {
  assertDbReady();

  const quiz = await Quiz.findOne({ _id: quizId, isPublished: true }).lean();
  if (!quiz) {
    throw new NotFoundError('Quiz not found or unavailable.');
  }

  return {
    id: String(quiz._id),
    title: quiz.title,
    category: quiz.category,
    categoryLabel: CATEGORY_LABELS[quiz.category] || quiz.category.toUpperCase(),
    group: getGroupName(quiz.category),
    groupKey: getGroupKey(quiz.category),
    difficulty: quiz.difficulty,
    durationSec: quiz.durationSec,
    questionCount: quiz.questions.length,
    questions: quiz.questions.map((q, index) => ({
      questionIndex: index,
      prompt: q.prompt,
      options: q.options,
    })),
  };
}

export async function submitQuizAttempt({ studentId, quizId, payload }) {
  assertDbReady();

  const quiz = await Quiz.findOne({ _id: quizId, isPublished: true }).lean();
  if (!quiz) {
    throw new NotFoundError('Quiz not found or unavailable.');
  }

  const totalQuestions = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
  if (totalQuestions === 0) {
    throw new AppError('This quiz currently has no questions.', 400, 'EMPTY_QUIZ');
  }

  const seenIndices = new Set();
  const submittedMap = new Map();

  for (const ans of payload.answers) {
    if (seenIndices.has(ans.questionIndex)) {
      throw new AppError(
        `Duplicate answer submitted for question index ${ans.questionIndex}.`,
        400,
        'INVALID_QUIZ_ANSWERS'
      );
    }
    const question = quiz.questions[ans.questionIndex];
    if (!question) {
      throw new AppError(
        `Question index ${ans.questionIndex} does not exist in this quiz.`,
        400,
        'INVALID_QUIZ_ANSWERS'
      );
    }
    if (ans.selectedIndex < 0 || ans.selectedIndex >= question.options.length) {
      throw new AppError(
        `Selected option index ${ans.selectedIndex} is out of bounds for question ${ans.questionIndex}.`,
        400,
        'INVALID_QUIZ_ANSWERS'
      );
    }
    seenIndices.add(ans.questionIndex);
    submittedMap.set(ans.questionIndex, ans.selectedIndex);
  }

  const gradedAnswers = [];
  const review = [];
  let score = 0;

  for (let i = 0; i < totalQuestions; i += 1) {
    const q = quiz.questions[i];
    const selectedIndex = submittedMap.has(i) ? submittedMap.get(i) : -1;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) score += 1;

    if (submittedMap.has(i)) {
      gradedAnswers.push({
        questionIndex: i,
        selectedIndex,
        isCorrect,
      });
    }

    review.push({
      questionIndex: i,
      prompt: q.prompt,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation || '',
    });
  }

  const percentage = Math.round((score / totalQuestions) * 100);

  const attemptDoc = await QuizAttempt.create({
    studentId,
    quizId: quiz._id,
    score,
    totalQuestions,
    percentage,
    timeTakenSec: payload.timeTakenSec ?? 0,
    answers: gradedAnswers,
    submittedAt: new Date(),
  });

  return {
    attemptId: String(attemptDoc._id),
    quizId: String(quiz._id),
    title: quiz.title,
    score,
    totalQuestions,
    percentage,
    timeTakenSec: attemptDoc.timeTakenSec,
    submittedAt: attemptDoc.submittedAt,
    review,
  };
}
