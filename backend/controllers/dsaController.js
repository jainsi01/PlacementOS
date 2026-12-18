import {
  createCustomDsaProblem,
  deleteCustomDsaProblem,
  listDsaProblems,
  upsertDsaProblemProgress,
} from '../services/dsaService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listDsaProblemsHandler = asyncHandler(async (req, res) => {
  const result = await listDsaProblems({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const createCustomDsaProblemHandler = asyncHandler(async (req, res) => {
  const data = await createCustomDsaProblem({
    studentId: req.user.id,
    payload: req.validated.body,
  });
  res.status(201).json({ success: true, data });
});

export const upsertDsaProgressHandler = asyncHandler(async (req, res) => {
  const data = await upsertDsaProblemProgress({
    studentId: req.user.id,
    problemId: req.validated.params.problemId,
    payload: req.validated.body,
  });
  res.status(200).json({ success: true, data });
});

export const deleteCustomDsaProblemHandler = asyncHandler(async (req, res) => {
  const data = await deleteCustomDsaProblem({
    studentId: req.user.id,
    problemId: req.validated.params.problemId,
  });
  res.status(200).json({ success: true, data });
});
