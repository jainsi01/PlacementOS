import {
  getQuizForAttempt,
  listPrepModules,
  listQuizzes,
  submitQuizAttempt,
  updatePrepModuleProgress,
} from '../services/prepService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listPrepModulesHandler = asyncHandler(async (req, res) => {
  const result = await listPrepModules({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({
    success: true,
    data: {
      summary: result.summary,
      modules: result.modules,
    },
    meta: result.meta,
  });
});

export const updatePrepModuleProgressHandler = asyncHandler(async (req, res) => {
  const data = await updatePrepModuleProgress({
    studentId: req.user.id,
    moduleId: req.validated.params.moduleId,
    payload: req.validated.body,
  });
  res.status(200).json({ success: true, data });
});

export const listQuizzesHandler = asyncHandler(async (req, res) => {
  const result = await listQuizzes({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({
    success: true,
    data: {
      quizzes: result.quizzes,
      recentAttempts: result.recentAttempts,
    },
    meta: result.meta,
  });
});

export const getQuizForAttemptHandler = asyncHandler(async (req, res) => {
  const data = await getQuizForAttempt({
    quizId: req.validated.params.quizId,
  });
  res.status(200).json({ success: true, data });
});

export const submitQuizAttemptHandler = asyncHandler(async (req, res) => {
  const data = await submitQuizAttempt({
    studentId: req.user.id,
    quizId: req.validated.params.quizId,
    payload: req.validated.body,
  });
  res.status(201).json({ success: true, data });
});
