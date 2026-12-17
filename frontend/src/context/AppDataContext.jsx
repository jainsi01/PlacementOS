import { createContext, useCallback, useContext, useState } from 'react';
import { placementService } from '../services/placementService';

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const [jobs, setJobs] = useState(() => placementService.getInitialJobs());
  const [companies, setCompanies] = useState(() => placementService.getInitialCompanies());
  const [applications, setApplications] = useState(() => placementService.getInitialApplications());
  const [dsaProblems, setDsaProblems] = useState(() => placementService.getInitialDsaProblems());
  const [prepModules, setPrepModules] = useState(() => placementService.getInitialPrepModules());
  const [notifications, setNotifications] = useState(() => placementService.getInitialNotifications());
  const [students, setStudents] = useState(() => placementService.getInitialAdminStudents());
  const [dailyGoal, setDailyGoal] = useState(4);

  const pushNotification = useCallback((notif) => {
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        createdAt: new Date().toISOString(),
        isRead: false,
        ...notif,
      },
      ...prev,
    ]);
  }, []);

  const applyToJob = useCallback(
    (job, resumeTitle) => {
      const exists = applications.some((app) => app.jobId === job.id && app.status !== 'withdrawn');
      if (exists) return null;

      const newApp = {
        id: `app-${Date.now()}`,
        jobId: job.id,
        companyName: job.companyName,
        roleTitle: job.title,
        location: job.location,
        ctcDisplay: job.ctcDisplay,
        status: 'applied',
        currentRound: 'Application Review',
        resumeTitle: resumeTitle || 'Ananya_Sharma_SDE_v3.pdf',
        appliedAt: new Date().toISOString(),
        nextInterviewAt: null,
        interviewMode: 'Pending shortlist',
        notes: '',
        timeline: [
          {
            stage: 'Applied',
            date: new Date().toISOString(),
            note: `Submitted with ${resumeTitle || 'Default Resume'}`,
          },
        ],
      };

      setApplications((prev) => [newApp, ...prev]);
      setJobs((prev) =>
        prev.map((item) => (item.id === job.id ? { ...item, applicantsCount: item.applicantsCount + 1 } : item))
      );
      pushNotification({
        category: 'application',
        title: `Applied to ${job.companyName}`,
        message: `Your application for ${job.title} has been submitted with ${newApp.resumeTitle}.`,
      });
      return newApp;
    },
    [applications, pushNotification]
  );

  const updateApplication = useCallback((appId, updates) => {
    setApplications((prev) =>
      prev.map((app) => (app.id === appId ? { ...app, ...updates } : app))
    );
  }, []);

  const withdrawApplication = useCallback((appId) => {
    setApplications((prev) =>
      prev.map((app) =>
        app.id === appId
          ? {
              ...app,
              status: 'withdrawn',
              timeline: [
                ...app.timeline,
                { stage: 'Withdrawn', date: new Date().toISOString(), note: 'Withdrawn by student' },
              ],
            }
          : app
      )
    );
  }, []);

  const updateDsaStatus = useCallback((problemId, status) => {
    setDsaProblems((prev) => prev.map((p) => (p.id === problemId ? { ...p, status } : p)));
  }, []);

  const addDsaProblem = useCallback((problem) => {
    setDsaProblems((prev) => [{ id: `dsa-${Date.now()}`, status: 'todo', notes: '', ...problem }, ...prev]);
  }, []);

  const incrementPrepTopic = useCallback((moduleId) => {
    setPrepModules((prev) =>
      prev.map((m) =>
        m.id === moduleId && m.topicsCompleted < m.topicsTotal
          ? { ...m, topicsCompleted: m.topicsCompleted + 1 }
          : m
      )
    );
  }, []);

  const markNotificationRead = useCallback((id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }, []);

  const saveJob = useCallback((jobInput) => {
    if (jobInput.id) {
      setJobs((prev) => prev.map((j) => (j.id === jobInput.id ? { ...j, ...jobInput } : j)));
    } else {
      const created = {
        ...jobInput,
        id: `job-${Date.now()}`,
        applicantsCount: 0,
        shortlistedCount: 0,
        status: jobInput.status || 'open',
      };
      setJobs((prev) => [created, ...prev]);
    }
  }, []);

  const saveCompany = useCallback((companyInput) => {
    if (companyInput.id) {
      setCompanies((prev) => prev.map((c) => (c.id === companyInput.id ? { ...c, ...companyInput } : c)));
    } else {
      setCompanies((prev) => [{ ...companyInput, id: `comp-${Date.now()}`, hiresLastYear: 0 }, ...prev]);
    }
  }, []);

  const verifyStudent = useCallback((studentId, status) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, verificationStatus: status } : s))
    );
  }, []);

  const updateStudentPlacement = useCallback((studentId, placementStatus, highestOffer) => {
    setStudents((prev) =>
      prev.map((s) =>
        s.id === studentId ? { ...s, placementStatus, highestOffer: highestOffer ?? s.highestOffer } : s
      )
    );
  }, []);

  return (
    <AppDataContext.Provider
      value={{
        jobs,
        companies,
        applications,
        dsaProblems,
        prepModules,
        notifications,
        students,
        dailyGoal,
        setDailyGoal,
        applyToJob,
        updateApplication,
        withdrawApplication,
        updateDsaStatus,
        addDsaProblem,
        incrementPrepTopic,
        markNotificationRead,
        markAllNotificationsRead,
        saveJob,
        saveCompany,
        verifyStudent,
        updateStudentPlacement,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
