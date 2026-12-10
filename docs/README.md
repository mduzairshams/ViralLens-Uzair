# ViralLens Architecture (Phase 0)

This directory will hold architecture notes, API specifications, and phase documentation as ViralLens evolves.

## Phase 0 Scope
- Monorepo setup with npm workspaces (`apps/web`, `apps/server`, `packages/shared`)
- Next.js (App Router, TypeScript, Tailwind CSS, shadcn/ui-style primitives, Lucide React) dashboard shell on port 3000
- Express.js (TypeScript, CORS, centralized error handling, request logging) API server on port 5000
- Health check endpoint (`GET /api/health`) and frontend connectivity indicator
