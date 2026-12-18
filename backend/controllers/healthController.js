import mongoose from 'mongoose';
import { getDatabaseHealth } from '../config/db.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getHealthStatus = asyncHandler(async (_req, res) => {
  const dbHealth = getDatabaseHealth();
  let pingOk = false;

  if (dbHealth.readyState === 1 && mongoose.connection.db) {
    await mongoose.connection.db.admin().ping();
    pingOk = true;
  }

  const healthy = dbHealth.readyState === 1 && pingOk;
  const statusCode = healthy ? 200 : 503;

  res.status(statusCode).json({
    success: healthy,
    data: {
      service: 'placementos-api',
      status: healthy ? 'ok' : 'degraded',
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database: {
        status: dbHealth.status,
        name: dbHealth.name,
        ping: pingOk ? 'ok' : 'failed',
      },
    },
  });
});
