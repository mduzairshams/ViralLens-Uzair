# Insighter

**An AI-powered document intelligence platform.**

Insighter is a secure PDF document management and processing platform built with a TypeScript monorepo architecture. Users can upload, manage, and process private PDF documents, extract page-aware text, and organize content into configurable chunks.

The current implementation establishes the foundation for future document-grounded AI interactions using Retrieval-Augmented Generation (RAG).

**Live App:** [https://insighter-three.vercel.app/](https://insighter-three.vercel.app/)
**Repository:** [https://github.com/mduzairshams/ViralLens-Uzair](https://github.com/mduzairshams/ViralLens-Uzair)

---

## Features

- User authentication, password recovery, and protected routes.
- Private PDF uploads and user-scoped document management.
- PDF validation and configurable file size limits.
- Page-aware text extraction using PDF.js.
- Configurable text chunking with overlap.
- Processing status tracking and retry support.
- Extracted-text preview with page references.
- Supabase Row Level Security (RLS) and private Storage.
- Generation-aware chunk persistence to prevent incomplete results from being published.

## Tech Stack

| Layer            | Technologies                             |
| ---------------- | ---------------------------------------- |
| Frontend         | Next.js, React, TypeScript, Tailwind CSS |
| Backend          | Node.js, Express.js, TypeScript          |
| Database         | Supabase PostgreSQL                      |
| Authentication   | Supabase Auth, Supabase SSR              |
| Storage          | Supabase Storage                         |
| PDF Processing   | PDF.js, @napi-rs/canvas                  |
| Shared Contracts | TypeScript, npm Workspaces               |
| Deployment       | Vercel and configured backend hosting    |

## Architecture

```text
Insighter/
├── apps/
│   ├── web/          # Next.js frontend
│   └── server/       # Express REST API
├── packages/
│   └── shared/       # Shared TypeScript contracts
├── supabase/
│   └── migrations/   # Database migrations
├── docs/
├── package.json
└── README.md
```

The frontend handles authentication, UI, and document interactions. The Express backend handles API requests, token verification, storage operations, and PDF processing. Shared contracts maintain consistency between both applications.

## How It Works

1. **Authentication:** Supabase Auth manages user registration, login, and sessions.
2. **Upload:** Users upload PDFs through the frontend. The backend validates files and stores them in a private Supabase bucket.
3. **Processing:** PDF.js extracts text page by page while retaining page references and approximate layout.
4. **Chunking:** Extracted text is divided into configurable chunks with overlap.
5. **Persistence:** Chunks are saved under a new processing generation and published only after successful completion.
6. **Preview:** Users can inspect extracted text and processing status.

## Running Locally

### Prerequisites

- Node.js >= 20.16.0
- npm >= 10.0.0
- A Supabase project.

### 1. Clone and install

```bash
git clone https://github.com/mduzairshams/ViralLens-Uzair.git
cd ViralLens-Uzair
npm install
```

### 2. Configure environment variables

Create the following files using the provided templates:

- `apps/server/.env`
- `apps/web/.env.local`

Configure the Supabase URL, backend service role key, frontend anon key, API URL, and other required settings.

See `.env.example` and the workspace-specific environment templates for the complete variable list.

**Security:** Never commit environment files or expose the Supabase service role key to the frontend.

### 3. Configure Supabase

- Set the local site URL to `http://localhost:3000`.
- Add `http://localhost:3000/auth/callback` as an allowed redirect URL.
- Apply the SQL migrations in `supabase/migrations/` in order.

If Phase 1 and Phase 2 are already applied, apply only the Phase 3 migration. Migrations are applied manually; the application does not execute them automatically.

### 4. Start the application

Run from the repository root:

```bash
npm run dev
```

- Frontend: [http://localhost:3000](http://localhost:3000)
- Backend: [http://localhost:5000](http://localhost:5000)

### Other Commands

```bash
npm run build
npm run typecheck
npm run lint
```

## Engineering Decisions & Trade-offs

**TypeScript Monorepo:** Separate frontend, backend, and shared packages provide clear boundaries and consistent API contracts. The trade-off is additional workspace configuration.

**Supabase:** Provides authentication, PostgreSQL, RLS, and private storage without maintaining separate infrastructure. The trade-off is platform dependency and configuration requirements.

**Backend Token Verification:** Every protected API request is verified against Supabase Auth rather than trusting frontend authentication state.

**Page-Aware Extraction:** Preserving page boundaries and approximate layout helps users inspect extracted content and supports future source-grounded answers. Complex table reconstruction remains best-effort.

**Generation-Aware Processing:** New chunks are published only after successful persistence, preventing incomplete or stale processing results from becoming visible.

**Synchronous Processing:** Keeps the current architecture simple, but long-running documents may increase request duration. Background processing will be needed as usage grows.

## What We Chose Not to Build

The current implementation focuses on secure document management and reliable PDF processing.

- **OCR:** Not included because the current pipeline processes selectable PDF text only.
- **Embeddings and Vector Search:** Deferred until document extraction and chunking are established.
- **RAG Chat and Gemini Integration:** Planned for future phases; the complete document-grounded question-answering workflow is not implemented.
- **Background Job Queue:** Deferred to avoid introducing operational complexity before it is needed.
- **Semantic Table Reconstruction:** Not guaranteed because PDF coordinates do not consistently represent table structures.

## Risks & Limitations

- Scanned PDFs require OCR, which is not currently supported.
- Complex layouts and tables may produce imperfect extracted text.
- Synchronous processing may become a bottleneck with larger documents or higher usage.
- Database and Storage cleanup require careful handling to avoid orphaned files.
- Phase 3 functionality depends on manually applying the database migration.
- Future RAG responses will depend on extraction quality and retrieval relevance; source references and answer evaluation will be important for reliability.

## Testing

Automated tests cover PDF extraction using generated PDF fixtures and unit-level chunking behavior.

Integration testing against a configured Supabase project is required for authentication, RLS, Storage, processing, and chunk persistence.

For manual verification, sign in, upload a selectable-text PDF, process it, inspect the extracted-text preview, and test scanned or malformed PDFs and retry behavior.

## AI-Assisted Development

AI tools were used to assist with implementation, debugging, and technical problem-solving. Generated suggestions were reviewed against the actual code and verified through builds, type checks, and testing.

See `AI_USAGE.md` and the applicable AI instruction files for development prompts, workflow, and an example of an incorrect AI suggestion that was identified and corrected.

## Demo

**Live Application:** [https://insighter-three.vercel.app/](https://insighter-three.vercel.app/)

---

**Developed as part of the ViralLens company assignment.**
