import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  changePasswordApi,
  loginApi,
  logoutApi,
  refreshSessionApi,
  registerStudentApi,
} from '../services/authService';
import { setAccessToken } from '../services/apiClient';

const AuthContext = createContext(null);

function normalizeSessionUser(authData) {
  if (!authData?.user) return null;
  const { user, profile } = authData;
  if (user.role === 'admin') {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      permissions: user.permissions || [],
      fullName: 'Placement Cell Admin',
      designation: 'Training & Placement Officer',
    };
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    permissions: user.permissions || [],
    fullName: profile?.fullName || user.email,
    rollNumber: profile?.rollNumber || '',
    branch: profile?.branch || '',
    batchYear: profile?.batchYear || 2026,
    cgpa: profile?.cgpa ?? 0,
    activeBacklogs: profile?.activeBacklogs ?? 0,
    phone: profile?.phone || '',
    bio: profile?.bio || '',
    skills: profile?.skills || [],
    links: profile?.links || {},
    verificationStatus: profile?.verificationStatus || 'pending',
    placementStatus: profile?.placementStatus || 'unplaced',
    highestOfferTier: profile?.highestOfferTier || 'none',
    college: 'University Placement Cell',
    resumes: [],
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let active = true;
    refreshSessionApi()
      .then((data) => {
        if (active) {
          setUser(normalizeSessionUser(data));
        }
      })
      .catch(() => {
        if (active) {
          setAccessToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setAuthReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async ({ email, password, roleHint }) => {
    const data = await loginApi({ email, password, roleHint });
    const nextUser = normalizeSessionUser(data);
    setUser(nextUser);
    return nextUser;
  }, []);

  const registerStudent = useCallback(async (payload) => {
    const data = await registerStudentApi({
      email: payload.email,
      password: payload.password,
      fullName: payload.fullName,
      rollNumber: payload.rollNumber,
      branch: payload.branch,
      batchYear: Number(payload.batchYear),
      cgpa: Number(payload.cgpa),
      activeBacklogs: Number(payload.activeBacklogs || 0),
      phone: payload.phone || '',
      skills: payload.skills || [],
    });
    const nextUser = normalizeSessionUser(data);
    setUser(nextUser);
    return nextUser;
  }, []);

  const updateProfile = useCallback((updates) => {
    setUser((prev) => (prev ? { ...prev, ...updates } : prev));
  }, []);

  const changePassword = useCallback(async ({ currentPassword, newPassword }) => {
    return changePasswordApi({ currentPassword, newPassword });
  }, []);

  const logout = useCallback(async () => {
    await logoutApi();
    setUser(null);
  }, []);

  const can = useCallback(
    (permission) => Boolean(user?.permissions?.includes(permission)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAuthenticated: Boolean(user),
        can,
        login,
        registerStudent,
        changePassword,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
