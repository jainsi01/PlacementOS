import {
  getAdminAnalyticsOverview,
  getStudentDashboardAnalytics,
  getStudentProgressAnalytics,
} from '../services/analyticsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getStudentDashboardHandler = asyncHandler(async (req, res) => {
  const data = await getStudentDashboardAnalytics({
    studentId: req.user.id,
  });
  res.status(200).json({ success: true, data });
});

export const getStudentProgressHandler = asyncHandler(async (req, res) => {
  const data = await getStudentProgressAnalytics({
    studentId: req.user.id,
    query: req.validated.query,
  });
  res.status(200).json({ success: true, data });
});

export const getAdminAnalyticsOverviewHandler = asyncHandler(async (req, res) => {
  const data = await getAdminAnalyticsOverview({
    query: req.validated.query,
  });
  res.status(200).json({ success: true, data });
});
