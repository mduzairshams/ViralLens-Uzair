# ViralLens

ViralLens is an AI-powered document intelligence platform built from scratch using a TypeScript monorepo architecture. Users can securely manage private PDF documents; later phases will add indexing and question answering grounded in those documents using Retrieval-Augmented Generation (RAG).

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
- Shared TypeScript interfaces for API contracts, including health, authentication, and document management

### Database & Auth
- **Supabase PostgreSQL** & **Supabase Auth**
- **pgvector** extension enabled for future RAG phases

### Storage & AI
- **Phase 2:** Private Supabase Storage PDF uploads and user-scoped document management
- **Future phases:** PDF text extraction, chunking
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
│           ├── controllers/    # HTTP request handlers (health, auth, documents)
│           ├── middleware/     # Request logging, requireAuth JWT guard, 404, error handling
│           ├── routes/         # Modular API routers (/api/health, /api/auth/me, /api/documents)
│           ├── services/       # Auth, document storage and API business logic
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

- **Node.js** `>= 20.16.0`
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
   - `DOCUMENT_MAX_FILE_SIZE_MB=20` (optional; defaults to 20 MB, maximum 200 MB)
   - `DOCUMENT_CHUNK_SIZE=1200` (optional; default maximum chunk size in characters)
   - `DOCUMENT_CHUNK_OVERLAP=120` (optional; default overlap in characters, must be smaller than the chunk size)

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

Apply the SQL migrations in order:

- **Option A — Supabase CLI:**
  ```bash
  supabase link --project-ref <your-project-ref>
  supabase db push
  ```
- **Option B — Supabase Dashboard SQL Editor:**
  Run `supabase/migrations/20261211000001_phase1_profiles_and_extensions.sql`, `supabase/migrations/20261211000002_phase2_documents_and_storage.sql`, then `supabase/migrations/20261211000003_phase3_document_processing.sql`.

For a project where Phase 1 and Phase 2 are already applied, run only `supabase/migrations/20261211000003_phase3_document_processing.sql` in the Supabase Dashboard SQL Editor. Do not rerun the previous migrations. The Phase 3 migration is committed as a file but is not executed by the application or build.

The migrations:
- Enables `pgcrypto` and `vector` (`pgvector`) extensions.
- Creates `public.profiles` linked 1:1 to `auth.users(id)` (`ON DELETE CASCADE`).
- Adds `handle_new_user()` trigger to automatically provision a profile on signup.
- Adds `handle_updated_at()` trigger to maintain `updated_at`.
- Enables Row Level Security (RLS) so authenticated users can only `SELECT` and `UPDATE` their own profile (`auth.uid() = id`).
- Creates `public.documents` with owner-scoped RLS, indexes, lifecycle status checks, and cascading user ownership.
- Creates the private `user-documents` Storage bucket, restricted to PDFs and 20 MB by default, with user-folder-scoped policies.
- Adds the `processing` and `processed` document states, the owner-scoped `document_chunks` table, generation-aware chunk storage, and RLS.

The backend enforces `DOCUMENT_MAX_FILE_SIZE_MB` (default 20 MB, maximum 200 MB). If raising it above 20 MB, also raise the bucket `file_size_limit` in the Phase 2 migration/project configuration. The browser reads the configured limit from the authenticated documents-list response.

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

## Current Implementation Status (Phase 3)

**Implemented:**
- Monorepo with `apps/web`, `apps/server`, and `packages/shared`
- Version-controlled Supabase SQL migration for `pgcrypto`, `vector`, `profiles`, triggers, and strict RLS
- Full authentication UI (`/signup`, `/login`, `/forgot-password`, `/reset-password`, `/auth/callback`, logout)
- Next.js SSR middleware route protection and session refresh
- Express `requireAuth` Bearer JWT verification and protected `GET /api/auth/me` endpoint
- Public `GET /api/health` endpoint
- Private PDF upload, list, detail, and delete endpoints under `/api/documents`
- User-scoped storage paths and document metadata RLS
- PDF extension, MIME type, signature, empty-file, and size validation
- My Documents upload, progress, listing, refresh, and confirmed deletion UI
- Page-aware PDF text extraction, table-layout-aware text preservation, configurable chunking, and authenticated processing/retry APIs
- Extracted-text preview with page references and clear scanned-page/password/corrupt-PDF errors

**Not Yet Implemented (Future Phases):**
- Embedding generation and `pgvector` similarity search
- Google Gemini API integration, RAG chat, and conversation management

**Processing and extraction notes:**
- Apply the Phase 3 migration manually in the Supabase SQL Editor after Phase 1 and Phase 2. This implementation does not execute migrations or verify the new schema against the live Supabase project.
- Authenticated `POST /api/documents/:id/process`, `GET /api/documents/:id/status`, and paginated `GET /api/documents/:id/chunks` endpoints are mounted under the existing authenticated documents router.
- The backend reads each page in order, preserves page boundaries and approximate row/column spacing using positioned PDF text items, and writes chunk batches under a new generation. A generation becomes visible only after all of its chunks are saved; failures leave it unpublished and retryable.
- Processing is synchronous and uses a database status claim to prevent duplicate work. A claim older than 30 minutes can be retried; generation IDs prevent a late stale request from publishing over the retry.
- PDF text extraction cannot perform OCR. Pages without selectable text are listed in document metadata; PDFs with no selectable text fail with a scanned/image-only explanation.
- Table row/cell reconstruction is best-effort because PDF text coordinates do not reliably encode semantic tables, especially for merged or multi-page cells. The preview retains line breaks and uses tabs for sufficiently separated columns; verify critical numeric tables against the source PDF.
- Automated tests use valid generated PDF fixtures and unit-level chunking checks. Authenticated processing, RLS, storage downloads, and chunk persistence require applying the migration and testing with a real Supabase account.
- To manually test: apply the Phase 3 migration, start the app with `npm run dev`, sign in using a real account, upload a selectable-text PDF from **My Documents**, wait for the real processing response, inspect the processed/page/chunk status, then open **View extracted text**. Try a scanned/image-only or malformed PDF to confirm the visible failure, and use **Retry processing** on a failed document.
- Deleting a document through the API removes its Storage object before its database record. If the record deletion fails, the API reports the partial failure and keeps the metadata for retry. Deleting an auth user cascades database rows but does not remove Storage objects; account deletion requires a separate cleanup workflow.
