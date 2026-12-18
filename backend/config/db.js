import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

function sanitizeConnectionError(error) {
  const raw = error?.message || 'Unknown MongoDB connection error';
  return raw.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@');
}

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;

function ensureSrvDnsFallback() {
  if (!env.MONGODB_URI.startsWith('mongodb+srv://')) return;
  const servers = dns.getServers();
  const onlyLoopback = servers.length === 0 || servers.every((addr) => addr === '127.0.0.1' || addr === '::1');
  if (onlyLoopback) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
}

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);
  ensureSrvDnsFallback();

  if (!listenersAttached) {
    mongoose.connection.on('error', (err) => {
      console.error(`[DB] MongoDB runtime error: ${sanitizeConnectionError(err)}`);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('[DB] MongoDB connection disconnected.');
    });

    mongoose.connection.on('reconnected', () => {
      console.info('[DB] MongoDB connection re-established.');
    });

    listenersAttached = true;
  }

  const connectOptions = {
    dbName: env.MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
  };

  try {
    const conn = await mongoose.connect(env.MONGODB_URI, connectOptions);
    console.info(`[DB] Connected to MongoDB Atlas (${conn.connection.host} / db: ${conn.connection.name})`);
    return conn.connection;
  } catch (error) {
    const safeMsg = sanitizeConnectionError(error);
    console.error(`[DB] Initial MongoDB Atlas connection failed: ${safeMsg}`);
    // Intentionally omit raw error as cause so connection credentials cannot leak via err.cause
    // eslint-disable-next-line preserve-caught-error
    throw new Error(`Database connection failed: ${safeMsg}`);
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    console.info('[DB] MongoDB connection closed.');
  }
}

export function getDatabaseHealth() {
  const stateCode = mongoose.connection.readyState;
  return {
    status: READY_STATES[stateCode] || 'unknown',
    readyState: stateCode,
    name: mongoose.connection.name || env.MONGODB_DB_NAME,
  };
}
