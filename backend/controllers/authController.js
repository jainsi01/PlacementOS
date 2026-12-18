import { env } from '../config/env.js';
import {
  changeUserPassword,
  getCurrentUserContext,
  loginUser,
  logoutUser,
  refreshUserSession,
  registerStudent,
} from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const REFRESH_COOKIE_NAME = 'refreshToken';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export const registerHandler = asyncHandler(async (req, res) => {
  const { refreshToken, ...payload } = await registerStudent(req.validated.body);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  res.status(201).json({
    success: true,
    data: payload,
  });
});

export const loginHandler = asyncHandler(async (req, res) => {
  const { refreshToken, ...payload } = await loginUser(req.validated.body);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  res.status(200).json({
    success: true,
    data: payload,
  });
});

export const refreshHandler = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME];
  try {
    const { refreshToken, ...payload } = await refreshUserSession(incomingToken);
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    res.status(200).json({
      success: true,
      data: payload,
    });
  } catch (error) {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    throw error;
  }
});

export const logoutHandler = asyncHandler(async (req, res) => {
  await logoutUser({
    userId: req.user?.id,
    incomingRefreshToken: req.cookies?.[REFRESH_COOKIE_NAME],
  });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  res.status(200).json({
    success: true,
    data: { message: 'Logged out successfully.' },
  });
});

export const meHandler = asyncHandler(async (req, res) => {
  const data = await getCurrentUserContext(req.user.id);
  res.status(200).json({
    success: true,
    data,
  });
});

export const changePasswordHandler = asyncHandler(async (req, res) => {
  const { accessToken, refreshToken } = await changeUserPassword({
    userId: req.user.id,
    currentPassword: req.validated.body.currentPassword,
    newPassword: req.validated.body.newPassword,
    ipAddress: req.ip,
  });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  res.status(200).json({
    success: true,
    data: { accessToken, message: 'Password updated successfully.' },
  });
});
