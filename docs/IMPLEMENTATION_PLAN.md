# PlacementOS — Implementation Plan

Each phase delivers an end-to-end, testable vertical slice across `backend/` and `frontend/`.

## Phase 0: Workspace Structure & Core Infrastructure
- **Goal:** Establish `backend/`, `frontend/`, `docs/`, environment templates, Docker compose, and base app entry points.
- **Exit Criteria:** Clean directory tree verified; no duplicate or extraneous folders.

## Phase 1: Foundation, Auth, RBAC & Student Verification
- **Backend:** Express server bootstrap, MongoDB connection, Zod validation middleware, error handler, `User` & `StudentProfile` models, JWT access/refresh auth, Admin seed script, Admin student verification & suspension endpoints.
- **Frontend:** Tailwind setup, Axios client with silent refresh interceptor, `AuthContext`, protected route guards, Student registration/login/profile pages, Admin login & student verification queue.
- **Exit Criteria:** Role-separated auth works; verified academic fields lock for students; RBAC/IDOR checks pass integration tests.

## Phase 2: Placement Engine (Companies, Jobs, Eligibility, Applications, Interviews)
- **Backend:** `Company`, `JobPosting`, `Application`, `InterviewSchedule` models, deterministic Eligibility Engine, application state machine, interview scheduling.
- **Frontend:** Admin Company/Job CRUD, Applicant pipeline & bulk status/interview modal; Student Job Board (with eligibility reasons), Application Tracker, and Interview Agenda.
- **Exit Criteria:** Full campus drive lifecycle runs end-to-end with strict server-side eligibility, deadline, and uniqueness enforcement.

## Phase 3: Resume Pipeline & Gemini AI (Analyzer & JD Match)
- **Backend:** Private PDF upload (`multer` + `%PDF` magic-byte check), `pdf-parse` text extractor, Gemini orchestrator with prompt-injection delimiting and Zod output schemas, `Resume` & `JdMatch` models, immutable `resumeSnapshot` wiring on applications.
- **Frontend:** Resume Vault + ATS Analyzer view, Job Detail "Match Resume to JD" panel, resume picker on Job Application.
- **Exit Criteria:** Real PDFs parse safely, Gemini responses validate and cache in MongoDB, and submitted applications preserve snapshots.

## Phase 4: Student Prep Suite & AI Mock Interviews
- **Backend:** Seeded `DsaProblem`, `PrepModule`, `Quiz` banks; `UserDsaProgress`, `UserPrepProgress`, `QuizAttempt`, `MockInterviewSession` models & endpoints; server-side quiz grading; multi-turn Gemini mock interview service.
- **Frontend:** DSA Tracker, Aptitude & Core CS Syllabus + Timed Quiz Runner, AI Mock Interview chat room + rubric scorecard view.
- **Exit Criteria:** All prep state persists in MongoDB; quiz keys remain hidden until submission; multi-turn AI interviews complete and save evaluations.

## Phase 5: Notifications, Announcements, Analytics & Production Hardening
- **Backend:** Targeted `Announcement` fan-out to `Notification`, Student & Admin MongoDB analytics aggregations, `AuditLog` tracking, rate-limit tuning.
- **Frontend:** Notification bell & inbox, Announcements feed, live Student Dashboard & Progress Analytics, Admin Cohort Placement Analytics dashboard.
- **Exit Criteria:** Zero hardcoded demo metrics; full automated test suite passing; security checklist verified.
