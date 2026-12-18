import {
  createCompany,
  deleteCompany,
  getCompanyById,
  listCompanies,
  updateCompany,
} from '../services/companyService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listCompaniesHandler = asyncHandler(async (req, res) => {
  const result = await listCompanies(req.validated.query);
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const getCompanyByIdHandler = asyncHandler(async (req, res) => {
  const data = await getCompanyById(req.validated.params.id);
  res.status(200).json({ success: true, data });
});

export const createCompanyHandler = asyncHandler(async (req, res) => {
  const data = await createCompany({
    payload: req.validated.body,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(201).json({ success: true, data });
});

export const updateCompanyHandler = asyncHandler(async (req, res) => {
  const data = await updateCompany({
    companyId: req.validated.params.id,
    payload: req.validated.body,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});

export const deleteCompanyHandler = asyncHandler(async (req, res) => {
  const data = await deleteCompany({
    companyId: req.validated.params.id,
    actorId: req.user.id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data });
});
