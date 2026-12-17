# AGENTS.md — PlacementOS Workspace Guidelines

## Repository Layout
- `backend/`: Express + Mongoose + JWT + Gemini API backend. Keep controllers thin, business logic in `services/`, request schemas in `validators/`, Mongoose models in `models/`.
- `frontend/`: React + Vite + Tailwind CSS frontend. Keep API clients in `services/`, reusable UI in `components/`, route screens in `pages/`, shared auth/state in `context/`.
- `docs/`: All product, architecture, schema, API, planning, and testing documentation.

## Architectural Rules
- Keep `backend/` and `frontend/` strictly decoupled; communicate only over `/api/v1/*` JSON endpoints.
- Enforce eligibility, placement policies, RBAC (`student` vs `admin`), and resource ownership strictly on the backend.
- Validate all incoming payloads with Zod in `backend/validators/`.
- Wrap untrusted user text (resumes, job descriptions) before sending to Gemini and validate all Gemini responses against strict JSON schemas.
- Do not create deeply nested folders or duplicate utilities across modules.
