import {
  getDatabaseOverview,
  getModelSchemaDetails,
  listAuditLogs,
  syncDatabaseIndexes,
} from '../services/databaseService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getDatabaseOverviewHandler = asyncHandler(async (req, res) => {
  const result = await getDatabaseOverview(req.validated.query);
  res.status(200).json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
});

export const getModelDetailsHandler = asyncHandler(async (req, res) => {
  const details = await getModelSchemaDetails(req.validated.params.modelName);
  res.status(200).json({
    success: true,
    data: details,
  });
});

export const syncIndexesHandler = asyncHandler(async (req, res) => {
  const result = await syncDatabaseIndexes({
    modelName: req.validated.body.modelName,
    actorId: req.user.id,
    actorRole: req.user.role,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getAuditLogsHandler = asyncHandler(async (req, res) => {
  const result = await listAuditLogs(req.validated.query);
  res.status(200).json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
});
