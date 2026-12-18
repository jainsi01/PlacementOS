import {
  getAdminStudentDetails,
  getOwnStudentProfile,
  listAdminStudents,
  overrideAdminStudentAcademic,
  updateAdminStudentAccountStatus,
  updateOwnStudentProfile,
  verifyAdminStudent,
} from '../services/profileService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOwnProfileHandler = asyncHandler(async (req, res) => {
  const data = await getOwnStudentProfile(req.user.id);
  res.status(200).json({ success: true, data });
});

export const updateOwnProfileHandler = asyncHandler(async (req, res) => {
  const data = await updateOwnStudentProfile(req.user.id, req.validated.body);
  res.status(200).json({ success: true, data });
});

export const listAdminStudentsHandler = asyncHandler(async (req, res) => {
  const result = await listAdminStudents(req.validated.query);
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const getAdminStudentDetailsHandler = asyncHandler(async (req, res) => {
  const data = await getAdminStudentDetails(req.validated.params.id);
  res.status(200).json({ success: true, data });
});

export const verifyAdminStudentHandler = asyncHandler(async (req, res) => {
  const data = await verifyAdminStudent({
    studentId: req.validated.params.id,
    status: req.validated.body.status,
    notes: req.validated.body.notes,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});

export const overrideAdminStudentAcademicHandler = asyncHandler(async (req, res) => {
  const data = await overrideAdminStudentAcademic({
    studentId: req.validated.params.id,
    updates: req.validated.body,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});

export const updateAdminStudentStatusHandler = asyncHandler(async (req, res) => {
  const data = await updateAdminStudentAccountStatus({
    studentId: req.validated.params.id,
    isActive: req.validated.body.isActive,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});
