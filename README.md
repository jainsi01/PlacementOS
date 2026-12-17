# PlacementOS

AI-powered placement preparation and campus job application management platform built on the MERN stack (MongoDB, Express.js, React.js + Vite, Tailwind CSS, Node.js), JWT authentication, and the Google Gemini API.

## Project Structure

```text
PlacementOS/
├── backend/     # Express.js REST API, Mongoose models, JWT auth, Gemini services
├── frontend/    # React + Vite SPA, Tailwind CSS, role-based portals
├── docs/        # PRD, architecture, schema, API docs, implementation plan, testing
├── .gitignore
├── docker-compose.yml
├── README.md
└── AGENTS.md
```

## Documentation

All project specifications and engineering guides live inside `docs/`:
- [PRD](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Testing Strategy](docs/TESTING.md)

## Quick Start (Coming in Phase 1+)

1. Configure `backend/.env` from `backend/.env.example`.
2. Configure `frontend/.env` from `frontend/.env.example`.
3. Install dependencies and start `backend` and `frontend` separately.
