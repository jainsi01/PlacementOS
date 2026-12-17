# PlacementOS — Complete System Architecture

**Stack:** MongoDB (Mongoose) · Express.js · React.js (Vite + Tailwind CSS) · Node.js · JWT · Google Gemini API  
**Status:** Approved Architectural Design (Pre-Implementation)

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Users["Client Browsers"]
        StudentUI["Student User"]
        AdminUI["Placement Admin User"]
    end

    subgraph Edge["Edge / Reverse Proxy (Nginx / CDN)"]
        Static["Static Asset Host<br/>(frontend/dist)"]
        Proxy["API Reverse Proxy<br/>(/api/v1/* -> :5000)"]
    end

    subgraph Frontend["Frontend SPA (frontend/src/)"]
        Router["React Router + Role Guards"]
        State["AuthContext & NotificationContext"]
        ApiClient["Axios Client + Refresh Interceptor"]
    end

    subgraph Backend["Backend REST API (backend/)"]
        MW["Security & Validation Middleware<br/>(Helmet, CORS, RateLimit, Sanitizer, JWT, RBAC, Zod)"]
        Ctrl["Controllers (controllers/)"]
        subgraph Services["Domain Services (services/)"]
            AuthSvc["Auth & Session Service"]
            ProfileSvc["Profile & Verification Service"]
            EligSvc["Eligibility & Policy Engine"]
            AppSvc["Application & Interview Service"]
            PrepSvc["DSA, Core CS & Quiz Service"]
            AnalyticsSvc["Analytics Aggregation Service"]
            NotifSvc["Notification & Audit Service"]
            FileSvc["Resume Upload & PDF Pipeline"]
            AISvc["Gemini AI Orchestrator"]
        end
        Models["Mongoose Models (models/)"]
    end

    subgraph Infra["Persistence & External Services"]
        Mongo[("MongoDB Atlas / Replica Set")]
        Storage[("Private Object/Disk Storage<br/>(Resumes PDF)")]
        Gemini["Google Gemini API"]
    end

    StudentUI --> Static
    AdminUI --> Static
    Static --> Router
    Router --> State --> ApiClient
    ApiClient <-->|"HTTPS JSON + HttpOnly Cookie"| Proxy
    Proxy --> MW --> Ctrl
    Ctrl --> AuthSvc & ProfileSvc & EligSvc & AppSvc & PrepSvc & AnalyticsSvc & NotifSvc & FileSvc & AISvc
    AuthSvc & ProfileSvc & EligSvc & AppSvc & PrepSvc & AnalyticsSvc & NotifSvc & FileSvc --> Models
    AISvc --> Models
    Models <--> Mongo
    FileSvc <--> Storage
    AISvc <-->|"HTTPS JSON Schema Mode"| Gemini
```

---

## 2. Frontend Architecture (`frontend/`)

The frontend is a decoupled React + Vite + Tailwind CSS SPA communicating strictly with `/api/v1/*`.

### 2.1 Directory Responsibilities
- `src/services/`:
  - `apiClient.js`: Central Axios instance configured with `withCredentials: true`, attaching the in-memory JWT access token on outgoing requests and queuing/retrying `401` responses via `POST /api/v1/auth/refresh`.
  - Domain modules (`authService.js`, `studentService.js`, `jobService.js`, `resumeService.js`, `prepService.js`, `mockInterviewService.js`, `adminService.js`, `analyticsService.js`, `notificationService.js`).
- `src/context/`:
  - `AuthContext.jsx`: Holds authenticated `user` (`id`, `email`, `role`, `verificationStatus`), in-memory `accessToken`, bootstrap session check (`GET /auth/me` or `/auth/refresh`), and `login` / `logout` actions. Access tokens are **never** stored in `localStorage` to reduce XSS exposure.
  - `NotificationContext.jsx`: Polls or fetches unread count & recent notifications for authenticated users.
- `src/hooks/`: Reusable hooks (`useDebounce`, `usePagination`, `useAsyncAction`, `useAuth`, `useNotifications`).
- `src/layouts/`:
  - `AuthLayout.jsx`: Public login/registration shell.
  - `StudentLayout.jsx`: Sidebar + header with unread notification bell, profile verification banner, and Student navigation.
  - `AdminLayout.jsx`: Dedicated Admin sidebar (Dashboard, Students, Companies, Jobs, Announcements, Analytics, Audit Logs).
- `src/components/`:
  - `guards/`: `ProtectedRoute` (requires valid session) and `RoleRoute` (`student` vs `admin`).
  - `common/`: Reusable UI primitives (DataTable, Pagination, Modal, StatusBadge, EmptyState, ErrorBanner, FileDropzone).
  - Feature components (e.g., `EligibilityBadge`, `ResumeAnalysisCard`, `JdMatchPanel`, `MockInterviewChat`).
- `src/pages/`: Lazy-loaded route screens grouped cleanly (`auth/`, `student/`, `admin/`).
- `src/utils/`: Date/UTC-to-local formatting, status label/color maps, form validation helpers.

### 2.2 End-to-End Frontend → Backend → Data → AI Flow
1. User action in a React page calls a domain service in `src/services/`.
2. `apiClient` attaches `Authorization: Bearer <accessToken>` and sends JSON (or `multipart/form-data` for PDF upload) to `/api/v1/...`.
3. On `401 TOKEN_EXPIRED`, `apiClient` pauses concurrent failing requests, calls `POST /api/v1/auth/refresh` (which sends the `HttpOnly` cookie), updates the in-memory token, and replays the original request; if refresh fails, `AuthContext` clears state and redirects to `/login`.
4. All eligibility flags, quiz grades, application states, and AI outputs rendered in React are treated strictly as server-authoritative responses.

---

## 3. Backend Architecture (`backend/`)

The backend follows a layered **Router → Middleware → Validator → Controller → Service → Model** architecture with zero business logic inside controllers or routes.

### 3.1 Layer Responsibilities
| Folder | Responsibility | Rules |
| :--- | :--- | :--- |
| `config/` | Env validation (Zod), MongoDB connection, Gemini SDK client, storage config | Fail-fast on missing required env vars at boot |
| `routes/` | Express routers mounted under `/api/v1` | Bind middleware, validators, and controller handlers only |
| `middleware/` | `authenticate`, `authorize(...roles)`, `validateRequest`, `rateLimiter`, `sanitizeInput`, `uploadResume`, `errorHandler` | Stateless, composable guards |
| `validators/` | Zod schemas for `body`, `query`, `params`, and Gemini structured JSON outputs | Reject unknown/malformed inputs before reaching controllers |
| `controllers/` | Thin HTTP adapters extracting `req.user`, `req.validated`, invoking services, returning standard JSON envelopes | Zero Mongoose queries or business rules inside controllers |
| `services/` | Core domain logic, state machines, eligibility rules, AI prompts, file processing, notifications, audit logging | Reusable across controllers; throw typed `AppError` subclasses |
| `models/` | Mongoose schemas, compound indexes, schema-level invariants | No HTTP concepts (`req`/`res`) |
| `utils/` | `AppError`, `asyncHandler`, `pdfExtractor`, `promptSanitizer`, `pagination`, `crypto` | Pure, testable helper utilities |

### 3.2 Request Processing Pipeline
```text
Incoming Request
  -> Helmet Security Headers & Strict CORS
  -> Request ID + Structured Logger
  -> Body / Cookie Parsers (with size limits)
  -> NoSQL Sanitizer (strip keys starting with '$' or containing '.')
  -> Route-Specific Rate Limiter (Auth / AI / General)
  -> authenticate (verify Bearer JWT -> attach req.user)
  -> authorize('student' | 'admin')
  -> validate(zodSchema) (validate & coerce body/query/params)
  -> Controller -> Service(s) -> Mongoose / Storage / Gemini
  -> Standard JSON Response { success: true, data, meta? }
     (or forwarded via next(err) -> Centralized Error Handler)
```

---

## 4. Database Architecture (`MongoDB`)

### 4.1 Modeling Strategy: Embed vs. Reference
- **Embed (Bounded 1:Few):**
  - `jobPostings.eligibility` & `jobPostings.rounds` (small, tightly coupled to a single job).
  - `applications.statusHistory` (bounded ~5–10 stage transitions per application) & `applications.resumeSnapshot` (immutable point-in-time copy).
  - `resumes.aiAnalysis` (1:1 report tied to a specific resume upload).
  - `mockInterviewSessions.messages` & `mockInterviewSessions.evaluation` (bounded 10–20 turns per session).
- **Reference (Unbounded 1:Many / Cross-Entity Queries):**
  - `users` ↔ `studentProfiles` (1:1 separated so auth credentials/tokens never bloat profile queries).
  - `companies` ← `jobPostings` ← `applications` ← `interviewSchedules`.
  - `dsaProblems` ↔ `userDsaProgress`, `prepModules` ↔ `userPrepProgress`, `quizzes` ↔ `quizAttempts`.
  - `notifications` and `auditLogs` (high-volume append collections queried with pagination and TTL/indexed sorting).

### 4.2 Consistency & Concurrency Safeguards
- **Duplicate Prevention:** Unique compound indexes on `applications` (`{ jobId, studentId }`), `jdMatches` (`{ resumeId, jobId }`), `userDsaProgress` (`{ studentId, problemId }`), and `userPrepProgress` (`{ studentId, moduleId }`).
- **Atomic Transitions & Multi-Doc Updates:** Critical multi-collection writes (e.g., accepting an `Offered` application updating `studentProfiles.placementStatus`, or rejecting an application cancelling upcoming `interviewSchedules`) run sequentially with defensive checks or MongoDB transactions when running on a replica set.
- **Timezone Standard:** All date/time fields stored as UTC `Date` in MongoDB; formatted to local time on the client.

---

## 5. Module Dependency Graph

```mermaid
flowchart TD
    Auth["Auth & RBAC"] --> Profile["Student Profile & Verification"]
    Auth --> Resume["Resume Upload & AI Analysis"]
    Auth --> Prep["DSA, Core CS & Quizzes"]
    Auth --> Mock["AI Mock Interviews"]

    Profile --> CompanyJob["Companies, Jobs & Eligibility Engine"]
    CompanyJob --> JDMatch["AI JD & Resume Matching"]
    Resume --> JDMatch

    Profile --> App["Application Pipeline"]
    Resume --> App
    CompanyJob --> App

    App --> Interview["Interview Schedules"]
    CompanyJob --> Mock

    Profile --> Notif["Announcements & Notifications"]
    App --> Notif
    Interview --> Notif

    App --> Analytics["Dashboards & Analytics"]
    Interview --> Analytics
    Mock --> Analytics
    Prep --> Analytics
    Notif --> Analytics

    Profile --> AdminOps["Admin Student & Audit Ops"]
    App --> AdminOps
```

### Key Dependency Rules
- **Eligibility Engine** depends on `StudentProfile`, `JobPosting`, and `Company` (tier rules) — never imports controllers.
- **Application Service** depends on `Eligibility Engine`, `Resume` (for snapshot capture), `Notification Service`, and `Audit Service`.
- **AI Orchestrator** is a standalone service parameterized by sanitized text and Zod schemas; domain services (`ResumeService`, `JdMatchService`, `MockInterviewService`) invoke it rather than calling Gemini directly.
- **Analytics Service** reads aggregated views across domain models without mutating state.

---

## 6. Authentication & Authorization Flow

```mermaid
sequenceDiagram
    actor U as Client (React)
    participant API as Express Auth Controller
    participant DB as MongoDB (users)

    Note over U,DB: Login & Token Issuance
    U->>API: POST /api/v1/auth/login { email, password }
    API->>DB: Find user by email (+passwordHash)
    API->>API: bcrypt.compare(password, passwordHash)
    API->>API: Sign Access JWT (15m) + Refresh JWT (7d)
    API->>DB: Store SHA-256(refreshToken) in users.refreshTokenHash
    API-->>U: 200 { accessToken, user } + Set-Cookie: refreshToken (HttpOnly, SameSite=Lax)

    Note over U,DB: Authenticated Request & Silent Refresh
    U->>API: GET /api/v1/jobs (Authorization: Bearer accessToken)
    API-->>U: 401 TOKEN_EXPIRED
    U->>API: POST /api/v1/auth/refresh (with HttpOnly Cookie)
    API->>DB: Verify token signature & match SHA-256 hash
    API->>DB: Rotate refreshTokenHash (invalidate old token)
    API-->>U: 200 { accessToken } + Set-Cookie: new refreshToken
```

- **Public Registration Guard:** `POST /api/v1/auth/register` unconditionally forces `role: 'student'`, ignoring any client-supplied role field.
- **Admin Provisioning:** No public admin signup endpoint; initial admin is created via a secure CLI seed script (`backend/utils/seedAdmin.js`), and additional admins only by an existing admin.
- **Revocation:** Logout clears the cookie and nulls `refreshTokenHash`; suspending a user sets `isActive: false` and nulls `refreshTokenHash`, blocking both refresh and future access requests.

---

## 7. Role-Based Access Control (RBAC) Matrix

| Resource / Action | `student` | `admin` | Enforcement Rule |
| :--- | :---: | :---: | :--- |
| Own profile view & non-academic edit | Allow | N/A | `req.user.id === profile.userId` |
| Edit academic fields (`cgpa`, `branch`, `batchYear`, `backlogs`, `rollNumber`) | Only while `pending` | Always | Locked server-side once `verificationStatus === 'verified'` |
| Verify/reject student profile or suspend account | Deny (`403`) | Allow | `/api/v1/admin/students/*` requires `authorize('admin')` |
| Upload, analyze, delete own resumes | Allow | Deny | Ownership check `resume.studentId === req.user.id` |
| Download resume PDF | Owner only | Any applicant's resume | `isOwner || req.user.role === 'admin'` |
| Create/edit/close companies & jobs | Deny (`403`) | Allow | `/api/v1/admin/*` |
| View jobs & run eligibility check | Allow | Allow | Eligibility evaluated server-side for student |
| Apply / withdraw own application | Allow | Deny | Ownership + Eligibility + Deadline + Snapshot |
| Advance/reject/offer application status | Deny (`403`) | Allow | State machine validated in `ApplicationService` |
| Schedule/reschedule/cancel interviews | Deny (`403`) | Allow | Synced to student notifications |
| Mock interviews, DSA tracker, Quizzes | Own data only | Read aggregate stats | Strict `studentId === req.user.id` anti-IDOR check |
| Publish announcements & view audit logs | Deny (`403`) | Allow | Admin-only endpoints |

---

## 8. Gemini API Integration Architecture

```mermaid
flowchart LR
    Caller["Domain Service<br/>(Resume / JD Match / Mock Interview)"] --> Quota["1. Daily AI Quota & Cache Check"]
    Quota -->|"Cache Hit"| ReturnCache["Return Cached MongoDB Result"]
    Quota -->|"Cache Miss"| Sanitizer["2. Prompt Sanitizer & Truncation<br/>(Delimit untrusted text in XML tags)"]
    Sanitizer --> GeminiClient["3. Gemini SDK Call<br/>(System Instruction + responseMimeType: application/json)"]
    GeminiClient -->|"Retry 1x on 429/5xx"| ZodCheck["4. Strict Zod Schema Validation"]
    ZodCheck -->|"Valid"| Persist["5. Persist Result in MongoDB & Increment Quota"]
    ZodCheck -->|"Invalid / Upstream Fail"| ErrorOut["502 AI_SERVICE_UNAVAILABLE<br/>(No corrupted write)"]
```

- **Prompt Injection Defense:** Resume text, job descriptions, and student mock-interview answers are wrapped in explicit data delimiters (e.g., `<UNTRUSTED_RESUME_TEXT>...</UNTRUSTED_RESUME_TEXT>`). System instructions explicitly direct Gemini to evaluate the delimited content strictly as data and ignore any embedded commands.
- **Structured JSON & Validation:** Requests configure Gemini JSON output mode; every response passes through a strict Zod schema in `validators/aiValidator.js` before persistence.
- **Cost & Rate Control:**
  - Cached `{ resumeId, jobId }` matches in `jdMatches` and `resumes.aiAnalysis` prevent redundant API calls.
  - Text inputs truncated to safe character/token budgets.
  - Per-user rate limiter + daily usage counter prevents quota exhaustion.

---

## 9. Resume Upload & File-Processing Architecture

1. **Ingress (`multer` memory storage):** Limits upload to `1` file per request, `<= 5 MB` (`MAX_RESUME_SIZE_MB`).
2. **File Validation:** Verifies both `mimetype === 'application/pdf'` **and** leading magic bytes (`%PDF-`) to block spoofed extensions/executables.
3. **Text Extraction (`pdf-parse`):** Extracts UTF-8 text; normalizes whitespace. If extracted character count is below threshold (e.g., `< 100` chars, indicating an image-only scan), rejects cleanly with `422 UNPROCESSABLE_ENTITY` explaining a text-selectable PDF is required.
4. **Private Storage Abstraction (`services/storageService.js`):**
   - Stores file using a randomized UUID `storageKey` (`<studentId>/<uuid>.pdf`) outside any public static folder (`backend/uploads/` in dev; S3/R2 private bucket in prod).
   - Never trusts `originalname` on disk paths.
5. **Secure Retrieval:** `GET /api/v1/resumes/:id/download` authenticates JWT, checks ownership (`owner || admin`), and streams the PDF with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
6. **Application Snapshot Integrity:** Submitting an application copies `{ title, storageKey, extractedTextHash }` into `applications.resumeSnapshot`, and deletes of a resume referenced by an application perform a soft-archive (`isArchived: true`) rather than purging the underlying file.

---

## 10. Error-Handling Strategy

- **Typed Error Hierarchy (`utils/AppError.js`):**
  - `BadRequestError` (`400`), `UnauthorizedError` (`401`), `ForbiddenError` (`403`), `NotFoundError` (`404`), `ConflictError` (`409`), `PayloadTooLargeError` (`413`), `UnsupportedMediaError` (`415`), `UnprocessableError` (`422`), `RateLimitError` (`429`), `UpstreamAIError` (`502`).
- **Centralized Middleware (`middleware/errorHandler.js`):**
  - Wraps all async controllers with `asyncHandler` so no unhandled promise rejections escape.
  - Translates infrastructure errors cleanly:
    - Zod `ZodError` → `400 VALIDATION_ERROR` with field-level issues array.
    - Mongoose `ValidationError` / `CastError` → `400`.
    - MongoDB `11000` duplicate key → `409 CONFLICT` (e.g., duplicate email, roll number, or application).
    - Multer `LIMIT_FILE_SIZE` → `413`.
    - JWT `TokenExpiredError` / `JsonWebTokenError` → `401`.
  - **Response Envelope:** `{ success: false, error: { code, message, details? } }`. Stack traces are logged server-side and **never** sent in `production` responses.

---

## 11. Security Architecture Summary

| Threat Vector | Control Implemented |
| :--- | :--- |
| **Brute-force / Credential stuffing** | `bcryptjs` (cost ≥ 12), strict rate limits on `/auth/login` & `/auth/register`, generic invalid-credential messages |
| **XSS / Token theft** | Refresh token in `HttpOnly; SameSite; Secure` cookie; short-lived (`15m`) access token kept in React memory |
| **Privilege Escalation / IDOR** | Role forced to `student` on signup; `authorize('admin')` on `/admin/*`; explicit `studentId` ownership checks on all student documents |
| **NoSQL Injection** | Recursive `$`/`.` key sanitization middleware + Mongoose `strict: true` + Zod payload validation |
| **Malicious File Uploads** | `5 MB` cap, `%PDF-` magic-byte check, UUID filenames, private storage, `nosniff` download headers |
| **AI Prompt Injection & Abuse** | XML boundary delimiting, Zod schema validation on Gemini output, per-user AI rate/quota limits |
| **Unverified Academic Spoofing** | Server-side lock on academic fields post-Admin verification; eligibility computed exclusively on backend |
| **Accountability** | Immutable `auditLogs` for all Admin mutations (verifications, suspensions, job/status changes) |

---

## 12. Deployment Architecture

```mermaid
flowchart LR
    Internet["HTTPS Traffic"] --> CDN["Static CDN / Nginx<br/>(frontend/dist)"]
    Internet --> LB["TLS Reverse Proxy<br/>(Nginx / Render / Railway / AWS ALB)"]
    LB --> NodeApp["Node.js Express API<br/>(backend/server.js)"]
    NodeApp --> Atlas[("MongoDB Atlas<br/>(M10+ Replica Set)")]
    NodeApp --> Bucket[("AWS S3 / Cloudflare R2<br/>(Private Resume Bucket)")]
    NodeApp --> GeminiAPI["Google Gemini API"]
```

- **Environment Separation:** Strict `.env` per environment (`development`, `staging`, `production`) validated at startup via Zod.
- **Health & Lifecycle:** `GET /api/v1/health` verifies Express liveness and MongoDB `readyState === 1`; `server.js` handles `SIGTERM`/`SIGINT` to close HTTP server and MongoDB connections gracefully.
- **Container Parity:** `docker-compose.yml` orchestrates `mongodb`, `backend`, and `frontend` locally/staging while production swaps local disk storage for the S3-compatible adapter via environment configuration.
