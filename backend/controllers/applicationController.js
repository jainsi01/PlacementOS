import {
  applyToJob,
  getMyApplicationById,
  listJobApplicants,
  listMyApplications,
  updateApplicationNotes,
  updateApplicationsStatus,
  withdrawApplication,
} from '../services/applicationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createApplicationHandler = asyncHandler(async (req, res) => {
  const data = await applyToJob({
    studentId: req.user.id,
    jobId: req.validated.body.jobId,
    resumeId: req.validated.body.resumeId,
  });
  res.status(201).json({ success: true, data });
});

export const listMyApplicationsHandler = asyncHandler(async (req, res) => {
  const result = await listMyApplications({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const getMyApplicationByIdHandler = asyncHandler(async (req, res) => {
  const data = await getMyApplicationById({
    studentId: req.user.id,
    applicationId: req.validated.params.id,
  });
  res.status(200).json({ success: true, data });
});

export const updateApplicationNotesHandler = asyncHandler(async (req, res) => {
  const data = await updateApplicationNotes({
    studentId: req.user.id,
    applicationId: req.validated.params.id,
    notes: req.validated.body.notes,
  });
  res.status(200).json({ success: true, data });
});

export const withdrawApplicationHandler = asyncHandler(async (req, res) => {
  const data = await withdrawApplication({
    studentId: req.user.id,
    applicationId: req.validated.params.id,
  });
  res.status(200).json({ success: true, data });
});

export const listJobApplicantsHandler = asyncHandler(async (req, res) => {
  const result = await listJobApplicants({
    jobId: req.validated.params.jobId,
    query: req.validated.query,
  });
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const bulkUpdateStatusHandler = asyncHandler(async (req, res) => {
  const updated = await updateApplicationsStatus({
    applicationIds: req.validated.body.applicationIds,
    status: req.validated.body.status,
    currentRound: req.validated.body.currentRound,
    note: req.validated.body.note,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data: { updatedCount: updated.length, applications: updated } });
});

export const singleUpdateStatusHandler = asyncHandler(async (req, res) => {
  const updated = await updateApplicationsStatus({
    applicationIds: [req.validated.params.id],
    status: req.validated.body.status,
    currentRound: req.validated.body.currentRound,
    note: req.validated.body.note,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data: updated[0] });
});
