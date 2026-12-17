# PlacementOS — Testing Strategy

## 1. Test Pyramid
1. **Unit Tests (Backend Services & Utilities):**
   - Eligibility Engine rules (CGPA, branches, active backlogs, batch, deadline, verification lock, placement status).
   - Application state-machine valid/invalid transitions.
   - Prompt sanitizer & Gemini Zod response schema parsers (mocked Gemini payloads including malformed/injected inputs).
   - Quiz server-side grading calculations.
2. **Integration Tests (API + MongoDB):**
   - Uses `node --test` + `supertest` against an isolated MongoDB test instance (`mongodb-memory-server` or dedicated test URI).
   - Auth flows: registration role coercion prevention, refresh token rotation, logout revocation, rate-limit responses.
   - RBAC & Anti-IDOR: student blocked from `/admin/*`, student A blocked from reading/deleting student B's resumes, applications, or mock interview sessions.
   - Edge cases: duplicate application `409 Conflict`, post-deadline application rejection, invalid/non-PDF file upload rejection, immutable `resumeSnapshot` preservation after resume deletion.
3. **Frontend Verification:**
   - Vite production build (`npm run build`) with zero errors.
   - End-to-end manual/browser smoke checklist covering Student & Admin critical paths.

## 2. Running Tests (Configured per Phase)
- Backend suite: `cd backend && npm test`
- Frontend build check: `cd frontend && npm run build`
