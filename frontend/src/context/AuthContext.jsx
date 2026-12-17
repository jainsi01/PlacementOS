import { createContext, useCallback, useContext, useState } from 'react';
import { PREVIEW_ADMIN_USER, PREVIEW_STUDENT_USER } from '../services/previewData';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  const login = useCallback(async ({ email, password, roleHint }) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    const normalizedEmail = (email || '').trim().toLowerCase();

    if (!normalizedEmail || !password || password.length < 6) {
      throw new Error('Please enter a valid institutional email and password (min 6 characters).');
    }

    const isAdmin = roleHint === 'admin' || normalizedEmail.includes('admin') || normalizedEmail.includes('tnp');
    const nextUser = isAdmin
      ? { ...PREVIEW_ADMIN_USER, email: normalizedEmail }
      : { ...PREVIEW_STUDENT_USER, email: normalizedEmail };

    setUser(nextUser);
    return nextUser;
  }, []);

  const loginDemoRole = useCallback((role) => {
    const nextUser = role === 'admin' ? { ...PREVIEW_ADMIN_USER } : { ...PREVIEW_STUDENT_USER };
    setUser(nextUser);
    return nextUser;
  }, []);

  const registerStudent = useCallback(async (payload) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const createdUser = {
      ...PREVIEW_STUDENT_USER,
      id: `stu-${Date.now()}`,
      fullName: payload.fullName.trim(),
      email: payload.email.trim().toLowerCase(),
      rollNumber: payload.rollNumber.trim().toUpperCase(),
      college: payload.college.trim(),
      branch: payload.branch,
      batchYear: Number(payload.batchYear),
      cgpa: Number(payload.cgpa),
      activeBacklogs: Number(payload.activeBacklogs || 0),
      skills: payload.skills || [],
      interests: payload.interests || [],
      verificationStatus: 'pending',
      placementStatus: 'unplaced',
    };
    setUser(createdUser);
    return createdUser;
  }, []);

  const updateProfile = useCallback((updates) => {
    setUser((prev) => (prev ? { ...prev, ...updates } : prev));
  }, []);

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        loginDemoRole,
        registerStudent,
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
