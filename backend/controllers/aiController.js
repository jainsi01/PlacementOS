import { getAiUsageSummary } from '../services/geminiService.js';
import {
  completeMockInterview,
  getMockInterviewById,
  listMyMockInterviews,
  startMockInterview,
  submitMockInterviewAnswer,
} from '../services/mockInterviewService.js';
import {
  analyzeResume,
  deleteOrArchiveResume,
  downloadResume,
  listMyResumes,
  matchJobWithResume,
  setDefaultResume,
  uploadResume,
} from '../services/resumeService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listMyResumesHandler = asyncHandler(async (req, res) => {
  const result = await listMyResumes({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({
    success: true,
    data: { resumes: result.resumes },
    meta: result.meta,
  });
});

export const uploadResumeHandler = asyncHandler(async (req, res) => {
  const resume = await uploadResume({
    studentId: req.user.id,
    file: req.file,
    title: req.body?.title,
  });
  res.status(201).json({ success: true, data: resume });
});

export const downloadResumeHandler = asyncHandler(async (req, res) => {
  const { buffer, filename } = await downloadResume({
    requesterId: req.user.id,
    requesterRole: req.user.role,
    resumeId: req.validated.params.resumeId,
  });

  const safeFilename = String(filename || 'resume.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(buffer);
});

export const setDefaultResumeHandler = asyncHandler(async (req, res) => {
  const resume = await setDefaultResume({
    studentId: req.user.id,
    resumeId: req.validated.params.resumeId,
  });
  res.status(200).json({ success: true, data: resume });
});

export const deleteResumeHandler = asyncHandler(async (req, res) => {
  const data = await deleteOrArchiveResume({
    studentId: req.user.id,
    resumeId: req.validated.params.resumeId,
  });
  res.status(200).json({ success: true, data });
});

export const analyzeResumeHandler = asyncHandler(async (req, res) => {
  const data = await analyzeResume({
    studentId: req.user.id,
    resumeId: req.validated.params.resumeId,
    force: req.validated.query.force === 'true',
  });
  res.status(200).json({ success: true, data });
});

export const matchJobWithResumeHandler = asyncHandler(async (req, res) => {
  const data = await matchJobWithResume({
    studentId: req.user.id,
    jobId: req.validated.params.id,
    resumeId: req.validated.body.resumeId,
    force: req.validated.body.force,
  });
  res.status(200).json({ success: true, data });
});

export const startMockInterviewHandler = asyncHandler(async (req, res) => {
  const session = await startMockInterview({
    studentId: req.user.id,
    payload: req.validated.body,
  });
  res.status(201).json({ success: true, data: session });
});

export const listMyMockInterviewsHandler = asyncHandler(async (req, res) => {
  const result = await listMyMockInterviews({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({
    success: true,
    data: { sessions: result.sessions },
    meta: result.meta,
  });
});

export const getMockInterviewHandler = asyncHandler(async (req, res) => {
  const session = await getMockInterviewById({
    studentId: req.user.id,
    sessionId: req.validated.params.sessionId,
  });
  res.status(200).json({ success: true, data: session });
});

export const submitMockAnswerHandler = asyncHandler(async (req, res) => {
  const session = await submitMockInterviewAnswer({
    studentId: req.user.id,
    sessionId: req.validated.params.sessionId,
    content: req.validated.body.content,
  });
  res.status(200).json({ success: true, data: session });
});

export const completeMockInterviewHandler = asyncHandler(async (req, res) => {
  const session = await completeMockInterview({
    studentId: req.user.id,
    sessionId: req.validated.params.sessionId,
  });
  res.status(200).json({ success: true, data: session });
});

export const getAiUsageHandler = asyncHandler(async (req, res) => {
  const data = await getAiUsageSummary({ userId: req.user.id });
  res.status(200).json({ success: true, data });
});
