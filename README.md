# ViralLens

ViralLens is an AI-powered document intelligence platform built from scratch using a TypeScript monorepo architecture. In future phases, users will be able to upload PDF documents, index them with vector embeddings, and ask questions grounded in their documents using Retrieval-Augmented Generation (RAG).

---

## Technology Stack

### Frontend (`apps/web`)
- **Next.js** (App Router)
- **TypeScript** (strict mode)
- **Tailwind CSS**
- **shadcn/ui**-style component primitives
- **Lucide React**

### Backend (`apps/server`)
- **Node.js**
- **Express.js**
- **TypeScript** (strict mode)
- **REST API architecture**

### Shared (`packages/shared`)
- Shared TypeScript interfaces for API contracts

### Planned for Future Phases (Not Yet Implemented)
- **Database & Auth:** Supabase PostgreSQL, Supabase Auth, Supabase Storage, `pgvector`
- **AI & RAG:** Google Gemini API (`@google/genai` SDK)

---

## Repository Structure

```text
virallens/
├── apps/
│   ├── web/                    # Next.js frontend (port 3000)
│   │   ├── app/                # App Router pages & layouts
│   │   ├── components/         # UI, layout, and dashboard components
│   │   ├── hooks/              # Custom React hooks
│   │   ├── lib/                # API client & utility helpers
│   │   └── types/              # Frontend TypeScript definitions
│   └── server/                 # Express REST API (port 5000)
│       └── src/
│           ├── config/         # Environment configuration
│           ├── controllers/    # HTTP request handlers
│           ├── middleware/     # Logging, 404, centralized error handling
│           ├── routes/         # Modular API routers
│           ├── services/       # Business logic layer
│           ├── utils/          # Custom error classes & helpers
│           └── types/          # Express type augmentations
├── packages/
│   └── shared/                 # Shared TypeScript types (@virallens/shared)
│       └── src/
├── supabase/
│   └── migrations/             # Reserved for future SQL migrations
├── docs/                       # Architecture and phase documentation
├── package.json                # npm workspaces & root scripts
├── .env.example                # Root environment template
└── README.md
```

---

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`

---

## Installation

Install all workspace dependencies from the repository root:

```bash
npm install
```

---

## Environment Configuration

Copy the environment templates to their respective local `.env` files before running the applications:

1. **Backend (`apps/server`):**
   ```bash
   cp apps/server/.env.example apps/server/.env
   ```
   Variables:
   - `PORT=5000`
   - `NODE_ENV=development`
   - `CORS_ORIGIN=http://localhost:3000`

2. **Frontend (`apps/web`):**
   ```bash
   cp apps/web/.env.example apps/web/.env.local
   ```
   Variables:
   - `NEXT_PUBLIC_API_URL=http://localhost:5000/api`

> **Security Note:** Never commit `.env` or `.env.local` files. Secret keys (such as future Gemini API keys or Supabase service-role keys) must remain strictly on the backend and never be exposed to `apps/web`.

---

## Development Commands

Run all commands from the repository root:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts both `apps/server` (port `5000`) and `apps/web` (port `3000`) concurrently |
| `npm run build` | Builds `@virallens/shared`, `apps/server`, and `apps/web` |
| `npm run lint` | Runs linting/checks across all workspaces |
| `npm run typecheck` | Runs TypeScript `tsc --noEmit` across all workspaces |

### Health Check Endpoint

```http
GET http://localhost:5000/api/health
```

Expected response:

```json
{
  "success": true,
  "message": "ViralLens API is running",
  "timestamp": "2026-12-10T19:15:00.000Z"
}
```

---

## Current Implementation Status (Phase 0)

**Implemented in Phase 0:**
- npm workspaces monorepo (`apps/web`, `apps/server`, `packages/shared`)
- Responsive Next.js App Router dashboard shell (Sidebar, Overview, Documents, Chat, Settings views with empty states)
- Express.js TypeScript REST API with CORS, request logging, centralized error handling, and `GET /api/health`
- Frontend-backend connectivity indicator (`apps/web/lib/api.ts` & `useHealthCheck`) that handles offline states gracefully

**Not Yet Implemented (Future Phases):**
- Supabase authentication, database connections, and tables
- PDF file upload, storage, and text extraction
- Embeddings generation and `pgvector` similarity search
- Google Gemini API integration and RAG chat functionality
