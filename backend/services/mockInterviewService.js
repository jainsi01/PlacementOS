import mongoose from 'mongoose';
import { JobPosting, MockInterviewSession } from '../models/index.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import {
  assertAiQuotaAvailable,
  evaluateMockInterviewWithGemini,
  generateMockQuestionWithGemini,
  incrementAiUsage,
} from './geminiService.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatSession(doc) {
  const messages = Array.isArray(doc.messages) ? doc.messages : [];
  const answeredCount = messages.filter((m) => m.sender === 'student').length;
  const maxQuestions = doc.maxQuestions || 6;

  return {
    id: String(doc._id),
    studentId: String(doc.studentId),
    targetRole: doc.targetRole,
    interviewType: doc.interviewType,
    difficulty: doc.difficulty,
    linkedJobId: doc.linkedJobId ? String(doc.linkedJobId) : null,
    maxQuestions,
    answeredCount,
    readyForEvaluation: doc.status === 'in_progress' && answeredCount >= maxQuestions,
    status: doc.status,
    messages: messages.map((m) => ({
      id: m._id ? String(m._id) : undefined,
      sender: m.sender,
      content: m.content,
      timestamp: m.timestamp,
    })),
    evaluation:
      doc.status === 'completed' && doc.evaluation?.overallScore !== undefined
        ? {
            overallScore: doc.evaluation.overallScore,
            technicalScore: doc.evaluation.technicalScore,
            communicationScore: doc.evaluation.communicationScore,
            problemSolvingScore: doc.evaluation.problemSolvingScore,
            feedbackSummary: doc.evaluation.feedbackSummary || '',
            strengths: doc.evaluation.strengths || [],
            weaknesses: doc.evaluation.weaknesses || [],
            actionPlan: doc.evaluation.actionPlan || [],
          }
        : null,
    completedAt: doc.completedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function startMockInterview({ studentId, payload }) {
  assertDbReady();

  let jobContext = '';
  if (payload.linkedJobId) {
    const job = await JobPosting.findById(payload.linkedJobId).lean();
    if (!job || job.status === 'draft') {
      throw new NotFoundError('Linked job posting not found.');
    }
    jobContext = `${job.title}\nSkills: ${(job.requiredSkills || []).join(', ')}\n${job.description}`;
  }

  await assertAiQuotaAvailable({ userId: studentId, feature: 'mock_interview' });

  const { question } = await generateMockQuestionWithGemini({
    targetRole: payload.targetRole,
    interviewType: payload.interviewType,
    difficulty: payload.difficulty,
    jobContext,
    messages: [],
    questionNumber: 1,
  });

  const session = await MockInterviewSession.create({
    studentId,
    targetRole: payload.targetRole,
    interviewType: payload.interviewType,
    difficulty: payload.difficulty,
    linkedJobId: payload.linkedJobId || null,
    maxQuestions: payload.maxQuestions || 6,
    status: 'in_progress',
    messages: [{ sender: 'ai', content: question, timestamp: new Date() }],
  });

  await incrementAiUsage({ userId: studentId, feature: 'mock_interview' });

  return formatSession(session);
}

export async function listMyMockInterviews({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 50 });
  const filter = { studentId };
  if (query.status) filter.status = query.status;

  const [total, docs] = await Promise.all([
    MockInterviewSession.countDocuments(filter),
    MockInterviewSession.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
  ]);

  return {
    sessions: docs.map(formatSession),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getMockInterviewById({ studentId, sessionId }) {
  assertDbReady();

  const session = await MockInterviewSession.findById(sessionId).lean();
  if (!session) {
    throw new NotFoundError('Mock interview session not found.');
  }

  if (String(session.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have access to this mock interview session.');
  }

  return formatSession(session);
}

export async function submitMockInterviewAnswer({ studentId, sessionId, content }) {
  assertDbReady();

  const session = await MockInterviewSession.findById(sessionId);
  if (!session) {
    throw new NotFoundError('Mock interview session not found.');
  }

  if (String(session.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have access to this mock interview session.');
  }

  if (session.status !== 'in_progress') {
    throw new ConflictError('This mock interview session has already ended.');
  }

  const priorStudentCount = session.messages.filter((m) => m.sender === 'student').length;
  if (priorStudentCount >= session.maxQuestions) {
    throw new ConflictError(
      'Maximum question limit reached for this session. Complete the session to generate your evaluation.'
    );
  }

  const nextMessages = [
    ...session.messages.map((m) => ({
      sender: m.sender,
      content: m.content,
      timestamp: m.timestamp,
    })),
    { sender: 'student', content: content.trim(), timestamp: new Date() },
  ];

  const newStudentCount = priorStudentCount + 1;
  if (newStudentCount < session.maxQuestions) {
    await assertAiQuotaAvailable({ userId: studentId, feature: 'mock_interview' });
    const { question } = await generateMockQuestionWithGemini({
      targetRole: session.targetRole,
      interviewType: session.interviewType,
      difficulty: session.difficulty,
      messages: nextMessages,
      questionNumber: newStudentCount + 1,
    });
    nextMessages.push({ sender: 'ai', content: question, timestamp: new Date() });
    await incrementAiUsage({ userId: studentId, feature: 'mock_interview' });
  }

  session.messages = nextMessages;
  await session.save();

  return formatSession(session);
}

export async function completeMockInterview({ studentId, sessionId }) {
  assertDbReady();

  const session = await MockInterviewSession.findById(sessionId);
  if (!session) {
    throw new NotFoundError('Mock interview session not found.');
  }

  if (String(session.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have access to this mock interview session.');
  }

  if (session.status === 'completed') {
    return formatSession(session);
  }

  const studentAnswers = session.messages.filter((m) => m.sender === 'student');
  if (studentAnswers.length < 2) {
    throw new AppError(
      'Submit at least 2 interview responses before requesting rubric evaluation.',
      400,
      'INSUFFICIENT_RESPONSES'
    );
  }

  await assertAiQuotaAvailable({ userId: studentId, feature: 'mock_interview' });

  const evalResult = await evaluateMockInterviewWithGemini({
    targetRole: session.targetRole,
    interviewType: session.interviewType,
    difficulty: session.difficulty,
    messages: session.messages,
  });

  session.evaluation = {
    overallScore: Math.round(evalResult.overallScore),
    technicalScore: Math.round(evalResult.technicalScore),
    communicationScore: Math.round(evalResult.communicationScore),
    problemSolvingScore: Math.round(evalResult.problemSolvingScore),
    feedbackSummary: evalResult.feedbackSummary,
    strengths: evalResult.strengths,
    weaknesses: evalResult.weaknesses,
    actionPlan: evalResult.actionPlan,
  };
  session.status = 'completed';
  session.completedAt = new Date();

  await session.save();
  await incrementAiUsage({ userId: studentId, feature: 'mock_interview' });

  return formatSession(session);
}
