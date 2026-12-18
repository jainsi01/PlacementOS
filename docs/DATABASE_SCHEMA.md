# PlacementOS — MongoDB Database Schema & Index Design

All collections include Mongoose `timestamps: true` (`createdAt`, `updatedAt` in UTC) unless noted otherwise, and enforce `strict: true`.

---

## 1. `users`
Authentication identity and session revocation state.
- **Fields:**
  - `email`: `String`, required, lowercase, trimmed
  - `passwordHash`: `String`, required (`select: false` by default)
  - `role`: `String`, enum `['student', 'admin']`, required, default `'student'`
  - `isActive`: `Boolean`, default `true`
  - `refreshTokenHash`: `String`, nullable (`select: false`)
  - `lastLoginAt`: `Date`
- **Indexes:**
  - `{ email: 1 }` — **unique** (fast login lookup & duplicate prevention)
  - `{ role: 1, isActive: 1 }` — admin/active user queries

## 2. `studentProfiles`
Academic record, verification state, and placement status (1:1 with `users`).
- **Fields:**
  - `userId`: `ObjectId` (ref `users`), required
  - `fullName`: `String`, required, trimmed
  - `rollNumber`: `String`, required, uppercase, trimmed
  - `branch`: `String`, required (e.g., `'CSE'`, `'IT'`, `'ECE'`, `'ME'`, `'MCA'`)
  - `batchYear`: `Number`, required (e.g., `2026`, `2027`)
  - `cgpa`: `Number`, required, min `0`, max `10`
  - `activeBacklogs`: `Number`, required, min `0`, default `0`
  - `phone`: `String`
  - `bio`: `String`
  - `skills`: `[String]`
  - `links`: `{ github: String, linkedin: String, portfolio: String }`
  - `verificationStatus`: `String`, enum `['pending', 'verified', 'rejected']`, default `'pending'`
  - `verificationNotes`: `String`
  - `verifiedBy`: `ObjectId` (ref `users`)
  - `verifiedAt`: `Date`
  - `placementStatus`: `String`, enum `['unplaced', 'placed', 'opted_out']`, default `'unplaced'`
  - `highestOfferTier`: `String`, enum `['none', 'standard', 'dream', 'super_dream']`, default `'none'`
- **Indexes:**
  - `{ userId: 1 }` — **unique**
  - `{ rollNumber: 1 }` — **unique**
  - `{ branch: 1, batchYear: 1, verificationStatus: 1, placementStatus: 1 }` — Admin directory filtering & targeted announcement fan-out
  - `{ cgpa: -1, activeBacklogs: 1 }` — eligibility queries

## 3. `resumes`
Uploaded PDF metadata, extracted text, and cached Gemini ATS analysis.
- **Fields:**
  - `studentId`: `ObjectId` (ref `users`), required
  - `title`: `String`, required (e.g., `"SDE Backend Resume v2"`)
  - `storageKey`: `String`, required
  - `originalFilename`: `String`, required
  - `mimeType`: `String`, required (`'application/pdf'`)
  - `fileSizeBytes`: `Number`, required
  - `extractedText`: `String`, required
  - `extractedTextHash`: `String`, required (SHA-256)
  - `aiAnalysis`: `{ atsScore: Number, summary: String, strengths: [String], improvements: [String], detectedSkills: [String], analyzedAt: Date }`
  - `isDefault`: `Boolean`, default `false`
  - `isArchived`: `Boolean`, default `false` (used when deleted after being attached to an application)
- **Indexes:**
  - `{ studentId: 1, isArchived: 1, createdAt: -1 }` — student resume vault listing

## 4. `companies`
Recruiting partner profiles managed by Admins.
- **Fields:**
  - `name`: `String`, required, trimmed
  - `industry`: `String`
  - `website`: `String`
  - `location`: `String`
  - `tier`: `String`, enum `['standard', 'dream', 'super_dream']`, default `'standard'`
  - `pocName`: `String`
  - `pocEmail`: `String`
  - `description`: `String`
  - `createdBy`: `ObjectId` (ref `users`), required
- **Indexes:**
  - `{ name: 1 }` — **unique** (case-insensitive collation or normalized `nameLower`)
  - `{ tier: 1 }`

## 5. `jobPostings`
Campus job drives with structured eligibility rules.
- **Fields:**
  - `companyId`: `ObjectId` (ref `companies`), required
  - `title`: `String`, required
  - `roleType`: `String`, enum `['full_time', 'internship', 'ppo']`, required
  - `ctcDisplay`: `String`, required (e.g., `"12 LPA"`)
  - `ctcNumeric`: `Number`, min `0` (normalized LPA for analytics)
  - `location`: `String`, required
  - `description`: `String`, required
  - `requiredSkills`: `[String]`
  - `eligibility`: `{ allowedBranches: [String], minCgpa: Number, maxBacklogs: Number, targetBatches: [Number], allowPlacedUpgrades: Boolean }`
  - `rounds`: `[{ name: String, order: Number }]`
  - `deadlineAt`: `Date`, required
  - `status`: `String`, enum `['draft', 'open', 'closed']`, default `'open'`
  - `createdBy`: `ObjectId` (ref `users`), required
- **Indexes:**
  - `{ status: 1, deadlineAt: 1 }` — active job board queries
  - `{ companyId: 1, createdAt: -1 }` — company drive history
  - `{ 'eligibility.targetBatches': 1, status: 1 }` & `{ 'eligibility.allowedBranches': 1, status: 1 }` — cohort eligibility filtering (separate indexes since MongoDB forbids parallel array compound indexes)

## 6. `applications`
Student job applications, immutable resume snapshot, and status transition audit trail.
- **Fields:**
  - `jobId`: `ObjectId` (ref `jobPostings`), required
  - `studentId`: `ObjectId` (ref `users`), required
  - `resumeId`: `ObjectId` (ref `resumes`), required
  - `resumeSnapshot`: `{ title: String, storageKey: String, extractedTextHash: String }`
  - `status`: `String`, enum `['applied', 'shortlisted', 'assessment', 'interview', 'offered', 'rejected', 'withdrawn']`, default `'applied'`
  - `currentRound`: `String`
  - `statusHistory`: `[{ status: String, note: String, changedBy: ObjectId, timestamp: Date }]`
  - `appliedAt`: `Date`, default `Date.now`
- **Indexes:**
  - `{ jobId: 1, studentId: 1 }` — **unique** (strict duplicate-application prevention)
  - `{ studentId: 1, appliedAt: -1 }` — Student Application Tracker
  - `{ jobId: 1, status: 1 }` — Admin Applicant Review & analytics funnel

## 7. `jdMatches`
Cached Gemini JD-to-Resume match evaluations.
- **Fields:**
  - `studentId`: `ObjectId` (ref `users`), required
  - `jobId`: `ObjectId` (ref `jobPostings`), required
  - `resumeId`: `ObjectId` (ref `resumes`), required
  - `matchScore`: `Number`, min `0`, max `100`, required
  - `matchedSkills`: `[String]`
  - `missingSkills`: `[String]`
  - `tailoringTips`: `[String]`
- **Indexes:**
  - `{ resumeId: 1, jobId: 1 }` — **unique** (cache lookup preventing redundant Gemini calls)
  - `{ studentId: 1, createdAt: -1 }`

## 8. `interviewSchedules`
Scheduled interview rounds tied to applications.
- **Fields:**
  - `applicationId`: `ObjectId` (ref `applications`), required
  - `jobId`: `ObjectId` (ref `jobPostings`), required
  - `studentId`: `ObjectId` (ref `users`), required
  - `roundName`: `String`, required
  - `scheduledAt`: `Date`, required (UTC)
  - `durationMinutes`: `Number`, default `45`
  - `mode`: `String`, enum `['online', 'offline']`, required
  - `locationOrLink`: `String`, required
  - `status`: `String`, enum `['scheduled', 'completed', 'cancelled', 'rescheduled']`, default `'scheduled'`
  - `studentPrepNotes`: `String`
  - `createdBy`: `ObjectId` (ref `users`), required
- **Indexes:**
  - `{ studentId: 1, scheduledAt: 1 }` — Student Interview Agenda
  - `{ applicationId: 1, status: 1 }` — cascade cancellation when application is rejected/withdrawn
  - `{ jobId: 1, scheduledAt: 1 }` — Admin schedule view

## 9. `mockInterviewSessions`
Conversational AI mock interview transcripts and rubric evaluations.
- **Fields:**
  - `studentId`: `ObjectId` (ref `users`), required
  - `targetRole`: `String`, required
  - `interviewType`: `String`, enum `['technical', 'behavioral', 'mixed']`, default `'mixed'`
  - `difficulty`: `String`, enum `['easy', 'medium', 'hard']`, default `'medium'`
  - `linkedJobId`: `ObjectId` (ref `jobPostings`), nullable
  - `maxQuestions`: `Number`, default `6`
  - `status`: `String`, enum `['in_progress', 'completed', 'abandoned']`, default `'in_progress'`
  - `messages`: `[{ sender: 'ai' | 'student', content: String, timestamp: Date }]`
  - `evaluation`: `{ overallScore: Number, technicalScore: Number, communicationScore: Number, problemSolvingScore: Number, strengths: [String], weaknesses: [String], actionPlan: [String] }`
  - `completedAt`: `Date`
- **Indexes:**
  - `{ studentId: 1, createdAt: -1 }`
  - `{ studentId: 1, status: 1 }`

## 10. `dsaProblems` & `userDsaProgress`
- **`dsaProblems`**:
  - Fields: `title`, `slug`, `difficulty` (`easy` | `medium` | `hard`), `topics[]`, `companyTags[]`, `externalUrl`, `isSystemCurated`, `createdBy` (nullable for curated)
  - Indexes: `{ slug: 1, createdBy: 1 }` (unique), `{ difficulty: 1, topics: 1 }`, `{ isSystemCurated: 1, createdBy: 1 }`
- **`userDsaProgress`**:
  - Fields: `studentId`, `problemId` (ref `dsaProblems`), `status` (`todo` | `attempted` | `solved` | `revise`), `notes`, `timeComplexity`, `spaceComplexity`, `attemptsCount`, `lastPracticedAt`
  - Indexes: `{ studentId: 1, problemId: 1 }` (**unique**), `{ studentId: 1, status: 1, lastPracticedAt: -1 }`

## 11. `prepModules` & `userPrepProgress`
- **`prepModules`**:
  - Fields: `category` (`quant` | `logical` | `verbal` | `os` | `dbms` | `cn` | `oops`), `topicName`, `subtopics[]`, `order`
  - Indexes: `{ category: 1, order: 1 }`
- **`userPrepProgress`**:
  - Fields: `studentId`, `moduleId` (ref `prepModules`), `completedSubtopics[]`, `confidenceLevel` (`1..5`)
  - Indexes: `{ studentId: 1, moduleId: 1 }` (**unique**)

## 12. `quizzes` & `quizAttempts`
- **`quizzes`**:
  - Fields: `title`, `category` (`quant` | `logical` | `verbal` | `os` | `dbms` | `cn` | `oops`), `difficulty`, `durationSec`, `questions[]` (`prompt`, `options[]`, `correctIndex`, `explanation`), `isPublished`
  - Indexes: `{ category: 1, isPublished: 1 }`
- **`quizAttempts`**:
  - Fields: `studentId`, `quizId`, `score`, `totalQuestions`, `percentage`, `timeTakenSec`, `answers[]` (`questionIndex`, `selectedIndex`, `isCorrect`), `submittedAt`
  - Indexes: `{ studentId: 1, submittedAt: -1 }`, `{ studentId: 1, quizId: 1 }`

## 13. `announcements`
Targeted placement cell notices.
- **Fields:**
  - `title`: `String`, required
  - `body`: `String`, required
  - `priority`: `String`, enum `['normal', 'urgent']`, default `'normal'`
  - `isPinned`: `Boolean`, default `false`
  - `targetAudience`: `{ type: 'all' | 'batch' | 'branch' | 'job_applicants', values: [String] }`
  - `createdBy`: `ObjectId` (ref `users`), required
- **Indexes:**
  - `{ isPinned: -1, createdAt: -1 }`
  - `{ 'targetAudience.type': 1, 'targetAudience.values': 1 }`

## 14. `notifications`
Persistent per-user in-app notifications.
- **Fields:**
  - `recipientId`: `ObjectId` (ref `users`), required
  - `type`: `String`, enum `['announcement', 'application_update', 'interview_scheduled', 'profile_verified', 'system']`, required
  - `title`: `String`, required
  - `message`: `String`, required
  - `linkUrl`: `String`
  - `isRead`: `Boolean`, default `false`
- **Indexes:**
  - `{ recipientId: 1, isRead: 1, createdAt: -1 }` — unread badge count & inbox pagination
  - `{ createdAt: 1 }` — optional TTL index (e.g., 180 days)

## 15. `aiUsageLogs` (Quota Control)
Tracks daily AI invocations per user for cost/rate protection.
- **Fields:** `userId`, `feature` (`resume_analysis` | `jd_match` | `mock_interview`), `dateKey` (`YYYY-MM-DD`), `count`
- **Indexes:** `{ userId: 1, feature: 1, dateKey: 1 }` (**unique**)

## 16. `auditLogs`
Immutable trail of sensitive Admin actions.
- **Fields:** `actorId`, `actorRole`, `action`, `targetCollection`, `targetId`, `metadata` (Mixed), `ipAddress`, `createdAt`
- **Indexes:** `{ createdAt: -1 }`, `{ actorId: 1, createdAt: -1 }`, `{ targetCollection: 1, targetId: 1 }`
