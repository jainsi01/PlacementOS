import {
  getMyInterviewById,
  listAdminInterviews,
  listMyInterviews,
  scheduleInterview,
  updateInterview,
  updateInterviewPrepNotes,
} from '../services/interviewService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listMyInterviewsHandler = asyncHandler(async (req, res) => {
  const result = await listMyInterviews({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const getMyInterviewByIdHandler = asyncHandler(async (req, res) => {
  const data = await getMyInterviewById({
    studentId: req.user.id,
    interviewId: req.validated.params.id,
  });
  res.status(200).json({ success: true, data });
});

export const updateInterviewPrepNotesHandler = asyncHandler(async (req, res) => {
  const data = await updateInterviewPrepNotes({
    studentId: req.user.id,
    interviewId: req.validated.params.id,
    prepNotes: req.validated.body.prepNotes,
  });
  res.status(200).json({ success: true, data });
});

export const listAdminInterviewsHandler = asyncHandler(async (req, res) => {
  const result = await listAdminInterviews(req.validated.query);
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const scheduleInterviewHandler = asyncHandler(async (req, res) => {
  const data = await scheduleInterview({
    payload: req.validated.body,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(201).json({ success: true, data });
});

export const updateInterviewHandler = asyncHandler(async (req, res) => {
  const data = await updateInterview({
    interviewId: req.validated.params.id,
    payload: req.validated.body,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});
