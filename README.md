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
- **Supabase SSR & JS Client** (`@supabase/ssr`, `@supabase/supabase-js`)

### Backend (`apps/server`)
- **Node.js**
- **Express.js**
- **TypeScript** (strict mode)
- **REST API architecture**
- **Supabase Admin Client** (`@supabase/supabase-js`)

### Shared (`packages/shared`)
- Shared TypeScript interfaces for API contracts (`HealthCheckResponse`, `ApiErrorResponse`, `UserProfile`, `AuthMeResponse`)

### Database & Auth
- **Supabase PostgreSQL** & **Supabase Auth**
- **pgvector** extension enabled for future RAG phases

### Planned for Future Phases (Not Yet Implemented)
- **Storage & Ingestion:** Supabase Storage PDF uploads, text extraction, chunking
- **AI & RAG:** Embeddings generation, `pgvector` similarity search, Google Gemini API (`@google/genai`), conversation management

---

## Repository Structure

```text
virallens/
├── apps/
│   ├── web/                    # Next.js frontend (port 3000)
│   │   ├── app/                # App Router pages (/, /documents, /chat, /settings, /login, /signup, /forgot-password, /reset-password, /auth/callback)
│   │   ├── components/         # UI, auth, layout, providers, and dashboard components
│   │   ├── hooks/              # Custom React hooks
│   │   ├── lib/                # API client, Supabase browser/server helpers, utilities
│   │   ├── middleware.ts       # Next.js SSR auth session refresh & route protection
│   │   └── types/              # Frontend TypeScript definitions
│   └── server/                 # Express REST API (port 5000)
│       └── src/
│           ├── config/         # Environment validation & Supabase admin client
│           ├── controllers/    # HTTP request handlers (health, auth)
│           ├── middleware/     # Request logging, requireAuth JWT guard, 404, error handling
│           ├── routes/         # Modular API routers (/api/health, /api/auth/me)
│           ├── services/       # Business logic layer
│           ├── utils/          # Custom error classes & helpers
│           └── types/          # Express type augmentations (req.user)
├── packages/
│   └── shared/                 # Shared TypeScript types (@virallens/shared)
│       └── src/
├── supabase/
│   └── migrations/             # Version-controlled SQL migrations
├── docs/                       # Architecture and phase documentation
├── package.json                # npm workspaces & root scripts
├── .env.example                # Root environment template
└── README.md
```

---

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`
- A **Supabase** project (for authentication and PostgreSQL)

---

## Installation

Install all workspace dependencies from the repository root:

```bash
npm install
```

---

## Supabase Project Setup & Environment Configuration

1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. In **Authentication -> URL Configuration**, add:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** `http://localhost:3000/auth/callback`
3. Copy the environment templates to local `.env` files:

   **Backend (`apps/server/.env`):**
   ```bash
   cp apps/server/.env.example apps/server/.env
   ```
   Set:
   - `PORT=5000`
   - `NODE_ENV=development`
   - `CORS_ORIGIN=http://localhost:3000`
   - `SUPABASE_URL=https://your-project-ref.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key`

   **Frontend (`apps/web/.env.local`):**
   ```bash
   cp apps/web/.env.example apps/web/.env.local
   ```
   Set:
   - `NEXT_PUBLIC_API_URL=http://localhost:5000/api`
   - `NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key`

> **Security Note:** Never commit `.env` or `.env.local` files. `SUPABASE_SERVICE_ROLE_KEY` must remain strictly on the backend and never be prefixed with `NEXT_PUBLIC_`.

---

## Applying Database Migrations

Apply the SQL migration in `supabase/migrations/20261211000001_phase1_profiles_and_extensions.sql`:

- **Option A — Supabase CLI:**
  ```bash
  supabase link --project-ref <your-project-ref>
  supabase db push
  ```
- **Option B — Supabase Dashboard SQL Editor:**
  Open **SQL Editor** in your Supabase project, paste the contents of `supabase/migrations/20261211000001_phase1_profiles_and_extensions.sql`, and run it.

This migration:
- Enables `pgcrypto` and `vector` (`pgvector`) extensions.
- Creates `public.profiles` linked 1:1 to `auth.users(id)` (`ON DELETE CASCADE`).
- Adds `handle_new_user()` trigger to automatically provision a profile on signup.
- Adds `handle_updated_at()` trigger to maintain `updated_at`.
- Enables Row Level Security (RLS) so authenticated users can only `SELECT` and `UPDATE` their own profile (`auth.uid() = id`).

---

## Authentication & Security Architecture

- **Frontend Auth (`apps/web`):**
  - Uses `@supabase/ssr` with the public anon key for Sign up (`/signup`), Login (`/login`), Forgot password (`/forgot-password`), Password reset (`/reset-password`), and PKCE code exchange (`/auth/callback`).
  - `apps/web/middleware.ts` refreshes session cookies on every request, redirects unauthenticated users away from protected routes (`/`, `/documents`, `/chat`, `/settings`) to `/login`, and redirects authenticated users away from `/login` and `/signup`.
  - `apps/web/lib/api.ts` provides `authenticatedApiRequest()`, which attaches the current Supabase `Bearer` access token to backend requests.
- **Backend Auth (`apps/server`):**
  - `validateEnv()` verifies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` at startup without printing secret values.
  - `requireAuth` middleware extracts the `Bearer` token from `Authorization`, validates it server-side via `supabase.auth.getUser(token)`, and attaches `req.user`.
  - `GET /api/auth/me` returns the authenticated user's profile from `public.profiles` using `req.user.id` (never trusting client-supplied user IDs).
  - `GET /api/health` remains public.
  - Request logging omits query strings and never logs `Authorization` headers or tokens.

---

## Development Commands

Run all commands from the repository root:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts both `apps/server` (port `5000`) and `apps/web` (port `3000`) concurrently |
| `npm run build` | Builds `@virallens/shared`, `apps/server`, and `apps/web` |
| `npm run lint` | Runs linting/checks across all workspaces |
| `npm run typecheck` | Runs TypeScript `tsc --noEmit` across all workspaces |

---

## Current Implementation Status (Phase 1)

**Implemented:**
- Monorepo with `apps/web`, `apps/server`, and `packages/shared`
- Version-controlled Supabase SQL migration for `pgcrypto`, `vector`, `profiles`, triggers, and strict RLS
- Full authentication UI (`/signup`, `/login`, `/forgot-password`, `/reset-password`, `/auth/callback`, logout)
- Next.js SSR middleware route protection and session refresh
- Express `requireAuth` Bearer JWT verification and protected `GET /api/auth/me` endpoint
- Public `GET /api/health` endpoint

**Not Yet Implemented (Future Phases):**
- PDF file upload, Supabase Storage buckets, and text extraction
- Document chunking, embedding generation, and `pgvector` similarity search
- Google Gemini API integration, RAG chat, and conversation management

**Known Limitations / Live Testing Note:**
- Live end-to-end Supabase signup, login, password reset, and valid-JWT `/api/auth/me` flows require a configured Supabase project (`.env` and `.env.local`). Without live credentials, only local builds, typechecking, linting, unauthenticated redirects, and 401/startup validation checks can be executed.
