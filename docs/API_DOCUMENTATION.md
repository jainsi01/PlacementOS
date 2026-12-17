# PlacementOS — REST API Documentation (v1)

**Base URL:** `/api/v1`  
**Standard Success Envelope:** `{ "success": true, "data": ..., "meta": { "page": 1, "limit": 20, "total": 100 } }`  
**Standard Error Envelope:** `{ "success": false, "error": { "code": "STRING_CODE", "message": "Human readable message", "details": [] } }`

---

## 1. Health & Authentication

| Method | Endpoint | Auth | Purpose | Key Input / Output |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Liveness & DB readiness | Returns `{ status: 'ok', db: 'connected' }` |
| `POST` | `/auth/register` | Public | Student signup (forces `role: 'student'`) | Body: `email, password, fullName, rollNumber, branch, batchYear` → `201` `{ accessToken, user }` + Refresh Cookie |
| `POST` | `/auth/login` | Public | Student/Admin login | Body: `email, password` → `200` `{ accessToken, user }` + Refresh Cookie |
| `POST` | `/auth/refresh` | Cookie | Rotate refresh token & issue new access JWT | Cookie `refreshToken` → `200` `{ accessToken }` + rotated cookie |
| `POST` | `/auth/logout` | Auth | Revoke refresh hash & clear cookie | `200` |
| `GET` | `/auth/me` | Auth | Fetch current user & profile summary | `200` `{ user, profile }` |

---

## 2. Student Profile & Resumes (`role: 'student'`)

| Method | Endpoint | Auth | Purpose | Key Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/students/profile` | Student | Get own `studentProfile` | Includes `verificationStatus`, `placementStatus` |
| `PUT` | `/students/profile` | Student | Update profile | Rejects academic field changes (`403`) if `verificationStatus === 'verified'` |
| `GET` | `/resumes` | Student | List active resumes | Excludes `isArchived: true` |
| `POST` | `/resumes` | Student | Upload PDF (`multipart/form-data`) | Field `resume` (<= 5 MB, `%PDF-` magic byte) + `title` → extracts text |
| `POST` | `/resumes/:id/analyze` | Student | Run/fetch Gemini ATS analysis | Returns cached `aiAnalysis` unless `?force=true` |
| `GET` | `/resumes/:id/download` | Owner or Admin | Download raw PDF securely | Streams with `Content-Disposition: attachment` |
| `PATCH` | `/resumes/:id/default` | Student | Mark resume as default | Unsets previous default |
| `DELETE` | `/resumes/:id` | Student | Delete or soft-archive resume | Archives if referenced by any `Application` |

---

## 3. Jobs, AI Matching, Applications & Interviews (Student)

| Method | Endpoint | Auth | Purpose | Key Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/jobs` | Student | List `open` jobs with pagination & filters | Each item annotated with server-computed `eligibility: { isEligible, reasons[] }` |
| `GET` | `/jobs/:id` | Student | Job details + eligibility + prior application status | `404` if `draft` |
| `POST` | `/jobs/:id/match` | Student | Run/fetch Gemini JD-vs-Resume match | Body: `{ resumeId, force? }` → cached in `jdMatches` |
| `POST` | `/applications` | Student | Apply to job with resume snapshot | Body: `{ jobId, resumeId }` → checks verified + eligible + deadline + unique (`409`) |
| `GET` | `/applications/me` | Student | List own applications & status timelines | Filterable by `status` |
| `PATCH` | `/applications/:id/withdraw` | Student | Withdraw own active application | Allowed only before `offered`/`rejected` & before drive cutoff |
| `GET` | `/interviews/me` | Student | List scheduled/past interviews | Sorted chronologically UTC |
| `PATCH` | `/interviews/:id/notes` | Student | Save private prep notes | Ownership check `studentId === req.user.id` |

---

## 4. Preparation Trackers & AI Mock Interviews (`role: 'student'`)

| Method | Endpoint | Auth | Purpose | Key Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/prep/dsa` | Student | List curated + own custom DSA problems merged with progress | Filters: `topic, difficulty, status, company, search` |
| `POST` | `/prep/dsa` | Student | Add custom personal DSA problem | Scoped to `createdBy: req.user.id` |
| `PUT` | `/prep/dsa/:problemId/progress` | Student | Upsert solve status, complexity & notes | Idempotent upsert |
| `GET` | `/prep/modules` | Student | Core CS & Aptitude syllabus + user progress | Filterable by `category` |
| `PUT` | `/prep/modules/:moduleId/progress` | Student | Update completed subtopics & confidence | Idempotent upsert |
| `GET` | `/prep/quizzes` | Student | List published quizzes + user best/last scores | No answer keys |
| `GET` | `/prep/quizzes/:id` | Student | Fetch quiz questions for attempt | Strips `correctIndex` & `explanation` |
| `POST` | `/prep/quizzes/:id/attempt` | Student | Submit answers & grade server-side | Body: `{ answers[], timeTakenSec }` → returns score + review |
| `POST` | `/mock-interviews` | Student | Start AI mock interview | Body: `{ targetRole, interviewType, difficulty, linkedJobId? }` → opening AI question |
| `GET` | `/mock-interviews` | Student | List own mock interview sessions | Paginated |
| `GET` | `/mock-interviews/:id` | Student | Fetch transcript & evaluation | Ownership check |
| `POST` | `/mock-interviews/:id/message` | Student | Submit answer & get next Gemini question | Auto-completes/prompts evaluation at `maxQuestions` |
| `POST` | `/mock-interviews/:id/complete` | Student | End session & generate Gemini rubric scorecard | Requires `>= 2` student responses |

---

## 5. Student Analytics, Announcements & Notifications

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/analytics/student/dashboard` | Student | Live KPIs: application funnel counts, next interviews, DSA/CS totals, prep streak |
| `GET` | `/analytics/student/progress` | Student | Topic-wise DSA breakdown, quiz accuracy trend, mock score progression |
| `GET` | `/announcements` | Student | Targeted & pinned announcements matching student's batch/branch/applications |
| `GET` | `/notifications` | Auth | Paginated notifications + `unreadCount` |
| `PATCH` | `/notifications/:id/read` | Auth | Mark single notification read (ownership checked) |
| `PATCH` | `/notifications/read-all` | Auth | Mark all user notifications read |

---

## 6. Admin Endpoints (`/api/v1/admin/*`, requires `role: 'admin'`)

| Method | Endpoint | Purpose | Key Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/students` | Search/filter student directory | Filters: `branch, batchYear, verificationStatus, placementStatus, minCgpa, q` |
| `GET` | `/admin/students/:id` | Full student profile, resumes, applications | Admin inspection |
| `PATCH` | `/admin/students/:id/verify` | Approve or reject student academic profile | Body: `{ status: 'verified' \| 'rejected', notes? }` → notifies student + audit log |
| `PATCH` | `/admin/students/:id/academic` | Admin override for verified academic fields | Updates CGPA/backlogs + audit log |
| `PATCH` | `/admin/students/:id/status` | Activate or suspend user account | Revokes `refreshTokenHash` on suspend + audit log |
| `GET/POST` | `/admin/companies` | List or create companies | Unique company name check |
| `PUT/DELETE` | `/admin/companies/:id` | Update or delete company | Blocks delete if active jobs exist (`409`) |
| `GET/POST` | `/admin/jobs` | List all drives or create job posting | Validates eligibility rules & future deadline |
| `PUT/PATCH` | `/admin/jobs/:id` | Edit job or update status (`open`/`closed`) | Audit logged |
| `GET` | `/admin/jobs/:id/applicants` | List applicants for a job with profile & resume | Filterable by `status, branch, minCgpa` |
| `PATCH` | `/admin/applications/bulk-status` | Advance/reject/offer multiple applicants | Body: `{ applicationIds[], status, currentRound?, note? }` → notifies & audit logs |
| `POST` | `/admin/interviews` | Schedule interview round for applicant(s) | Validates active application + notifies student |
| `PATCH` | `/admin/interviews/:id` | Reschedule/complete/cancel interview | Notifies student |
| `GET/POST` | `/admin/announcements` | List or publish targeted announcement | Fans out `notifications` asynchronously/in batches |
| `DELETE` | `/admin/announcements/:id` | Remove announcement | Audit logged |
| `GET` | `/admin/analytics/overview` | Cohort placement %, branch breakdown, CTC stats, drive funnel | MongoDB aggregation pipelines |
| `GET` | `/admin/audit-logs` | Paginated admin mutation trail | Filterable by `action, actorId` |
