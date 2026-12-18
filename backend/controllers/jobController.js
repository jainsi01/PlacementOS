import {
  createJob,
  deleteJob,
  getAdminJobById,
  getStudentJobById,
  listAdminJobs,
  listStudentJobs,
  updateJob,
  updateJobStatus,
} from '../services/jobService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listStudentJobsHandler = asyncHandler(async (req, res) => {
  const result = await listStudentJobs({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const getStudentJobByIdHandler = asyncHandler(async (req, res) => {
  const data = await getStudentJobById({
    studentId: req.user.id,
    jobId: req.validated.params.id,
  });
  res.status(200).json({ success: true, data });
});

export const listAdminJobsHandler = asyncHandler(async (req, res) => {
  const result = await listAdminJobs(req.validated.query);
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const getAdminJobByIdHandler = asyncHandler(async (req, res) => {
  const data = await getAdminJobById(req.validated.params.id);
  res.status(200).json({ success: true, data });
});

export const createJobHandler = asyncHandler(async (req, res) => {
  const data = await createJob({
    payload: req.validated.body,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(201).json({ success: true, data });
});

export const updateJobHandler = asyncHandler(async (req, res) => {
  const data = await updateJob({
    jobId: req.validated.params.id,
    payload: req.validated.body,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});

export const updateJobStatusHandler = asyncHandler(async (req, res) => {
  const data = await updateJobStatus({
    jobId: req.validated.params.id,
    status: req.validated.body.status,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});

export const deleteJobHandler = asyncHandler(async (req, res) => {
  const data = await deleteJob({
    jobId: req.validated.params.id,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});
