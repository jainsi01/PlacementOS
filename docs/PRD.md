# PlacementOS — Product Requirements Document (PRD)

**Version:** 1.0  
**Target Stack:** MongoDB, Express.js, React.js (Vite + Tailwind CSS), Node.js, JWT, Google Gemini API  
**Status:** Approved Baseline

---

## 1. Executive Summary & Product Objective

### 1.1 Product Objective
**PlacementOS** is a production-grade, AI-powered campus placement management and career preparation platform designed for universities. It unifies two traditionally fragmented workflows into one system of record:
1. **Placement Cell Operations (Admin):** Managing recruiting companies, eligibility-gated job drives, application pipelines, interview schedules, announcements, and cohort placement analytics.
2. **Student Career Preparation & Application Execution (Student):** Maintaining verified academic profiles, analyzing and tailoring resumes against job descriptions via AI, practicing technical/behavioral interviews, tracking DSA and Core CS/Aptitude readiness, and managing applications through to offer acceptance.

### 1.2 Core Engineering Principles
- **Deterministic Eligibility & Policy Enforcement:** Job visibility, application eligibility, and placement policy locks (backlog caps, CGPA cutoffs, placement status) are enforced server-side on every read and write.
- **Persistent, Auditable State:** Application statuses, resume snapshots per application, mock interview transcripts, and admin overrides persist in MongoDB with timestamps and audit logs.
- **Grounded, Schema-Validated AI:** Gemini API integrations (Resume Analysis, JD Matching, Mock Interviews) enforce structured JSON outputs, prompt-injection sanitization, per-user rate limits, and graceful fallbacks.

### 1.3 Success Metrics (KPIs)
| Category | Metric | Target (First Full Cohort) |
| :--- | :--- | :--- |
| **Adoption** | % of eligible graduating cohort with verified profiles | ≥ 90% within 3 weeks of launch |
| **Engagement** | Weekly Active Students (WAS) logging prep or applications | ≥ 70% during active placement season |
| **AI Utility** | Resume-to-JD match checks performed prior to job submission | ≥ 60% of submitted applications |
| **Operational Efficiency** | Admin time to publish a drive and export eligible shortlist | < 5 minutes |
| **Reliability** | Core API availability & p95 non-AI response latency | ≥ 99.5% uptime; p95 < 300 ms |

---

## 2. Target Users & Personas

1. **University Student (Primary):**
   - *Active Applicant (Final Year):* Eligibility checks, resume tailoring, application tracking, interview scheduling.
   - *Skill Builder (Pre-Final Year):* Daily DSA, Core CS/Aptitude mastery, AI mock interviews.
   - *Offer Holder (Policy-Restricted):* Subject to university placement rules (e.g., Dream/Super-Dream tier upgrade constraints).
2. **Placement Cell Admin / T&P Officer (Primary):**
   - Verifies student academic profiles, manages companies and job drives, updates application shortlists, schedules interviews, broadcasts targeted announcements, and monitors cohort analytics.
3. **External Company Recruiter (Out-of-Scope for v1):**
   - Handled via Admin in v1; `Company` and `JobPosting` models remain cleanly decoupled for a future v2 portal.

---

## 3. Feature Categorization: MVP vs. Advanced

| Domain | MVP Features (v1.0) | Advanced Features (v1.1+) |
| :--- | :--- | :--- |
| **Auth & Profiles** | Student signup/login, seeded Admin login, JWT access + HTTP-only refresh cookie, academic profile & Admin verification lock | Email OTP verification, password reset flow, Admin 2FA (TOTP), CSV bulk student import |
| **Dashboards** | Live Student dashboard (funnel, interviews, streak, announcements) & Admin dashboard (active drives, pending verifications, placed count) | AI "Today's Focus" study plan, downloadable PDF reports |
| **Companies & Jobs** | Admin CRUD for Companies & Jobs, structured eligibility criteria, server-side eligibility evaluation, deadline enforcement | Multi-tier placement policy engine, external off-campus job tracker, CSV shortlist export/import |
| **Applications & Interviews** | Apply with resume snapshot, withdraw before deadline, state machine (`Applied` → `Shortlisted` → `Assessment` → `Interview` → `Offered`/`Rejected`/`Withdrawn`), interview schedule CRUD & student prep notes | Schedule conflict detection, `.ics` calendar export, round reflection archive |
| **AI Resume & JD Match** | Secure PDF upload + text extraction, Gemini structured ATS analysis, Gemini JD-vs-Resume match score & tailoring tips (cached) | DOCX support, side-by-side version diff, batch job ranking |
| **AI Mock Interviews** | Multi-turn Gemini conversational mock interview persisted in MongoDB + structured rubric scorecard | Voice mode (Web Speech API), adaptive follow-ups, integrated coding scratchpad |
| **Prep Trackers** | Curated + custom DSA problem tracker, Aptitude/Core CS syllabus progress + server-scored timed MCQ quizzes | Spaced-repetition queue, Gemini custom quizzes on weak topics, LeetCode/Codeforces sync |
| **Analytics** | Real MongoDB-aggregated Student progress charts & Admin cohort placement analytics | Anonymized cohort percentile benchmarking, YoY historical comparison |
| **Notifications & Announcements** | Targeted Admin announcements + persistent in-app notification center | Email digests, WebSocket/SSE real-time push, read receipts |

---

## 4. Module Acceptance Criteria & Dependencies

Detailed acceptance criteria and dependency graphs are maintained alongside:
- [Architecture Blueprint](ARCHITECTURE.md)
- [Database Schema](DATABASE_SCHEMA.md)
- [API Documentation](API_DOCUMENTATION.md)
- [Implementation Plan](IMPLEMENTATION_PLAN.md)
- [Testing Strategy](TESTING.md)
