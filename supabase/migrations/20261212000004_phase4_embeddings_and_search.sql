-- ============================================================================
-- ViralLens Phase 4: Gemini Embeddings & pgvector Semantic Search
-- ============================================================================
-- Apply after Phase 1, Phase 2, and Phase 3 migrations.
--
-- Design Decisions:
--   1. Model & Dimensions: gemini-embedding-001 configured with
--      outputDimensionality = 768 (Matryoshka Representation Learning).
--      768 dimensions provides strong retrieval quality while remaining well
--      under pgvector's 2000-dimension index limit and halving storage/memory
--      compared to 1536 dimensions.
--   2. Storage Location: Embedding columns live directly on public.document_chunks
--      so existing owner-scoped foreign keys (ON DELETE CASCADE), RLS policies,
--      and generation_id isolation automatically protect and clean up embeddings.
--   3. Index Strategy: Partial HNSW index using vector_cosine_ops
--      (WHERE embedding IS NOT NULL). HNSW requires no training step and works
--      reliably from 0 rows upward, unlike IVFFlat which degrades on small tables.
-- ============================================================================

-- Ensure pgvector is enabled (idempotent with Phase 1).
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Update documents status & embedding metadata
ALTER TABLE public.documents
  DROP CONSTRAINT IF EXISTS documents_status_check;

ALTER TABLE public.documents
  ADD CONSTRAINT documents_status_check
  CHECK (
    status IN (
      'uploading',
      'uploaded',
      'extracting',
      'embedding',
      'ready',
      'processing',
      'processed',
      'failed'
    )
  );

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS embeddings_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS embedding_model text,
  ADD COLUMN IF NOT EXISTS embedding_dimensions integer;

-- 2. Add pgvector embedding column & metadata to document_chunks
ALTER TABLE public.document_chunks
  ADD COLUMN IF NOT EXISTS embedding vector(768),
  ADD COLUMN IF NOT EXISTS embedding_model text,
  ADD COLUMN IF NOT EXISTS embedded_at timestamptz;

-- 3. Partial HNSW cosine-similarity index for fast semantic retrieval
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
  ON public.document_chunks
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64)
  WHERE embedding IS NOT NULL;

-- Supporting index for filtering active, embedded chunks per user/document
CREATE INDEX IF NOT EXISTS idx_document_chunks_user_doc_gen_embedded
  ON public.document_chunks (user_id, document_id, generation_id)
  WHERE embedding IS NOT NULL;

-- 4. Owner-scoped vector similarity search function
-- Called by the Express backend using service_role after JWT verification.
-- Enforces user_id ownership, active generation_id, ready status, and
-- optional document_id filtering at the database level.
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  p_user_id uuid,
  p_query_embedding vector(768),
  p_match_count integer DEFAULT 5,
  p_document_id uuid DEFAULT NULL,
  p_min_similarity double precision DEFAULT 0.0
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  filename text,
  chunk_index integer,
  content text,
  page_start integer,
  page_end integer,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public, extensions
AS $$
  SELECT
    c.id AS chunk_id,
    c.document_id,
    d.filename,
    c.chunk_index,
    c.content,
    c.page_start,
    c.page_end,
    1 - (c.embedding <=> p_query_embedding) AS similarity
  FROM public.document_chunks AS c
  INNER JOIN public.documents AS d
    ON d.id = c.document_id
   AND d.user_id = c.user_id
  WHERE c.user_id = p_user_id
    AND d.user_id = p_user_id
    AND d.status IN ('ready', 'processed')
    AND d.active_chunk_generation_id IS NOT NULL
    AND c.generation_id = d.active_chunk_generation_id
    AND c.embedding IS NOT NULL
    AND (p_document_id IS NULL OR c.document_id = p_document_id)
    AND (1 - (c.embedding <=> p_query_embedding)) >= p_min_similarity
  ORDER BY c.embedding <=> p_query_embedding ASC
  LIMIT LEAST(GREATEST(COALESCE(p_match_count, 5), 1), 25);
$$;

REVOKE ALL ON FUNCTION public.match_document_chunks(
  uuid,
  vector,
  integer,
  uuid,
  double precision
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.match_document_chunks(
  uuid,
  vector,
  integer,
  uuid,
  double precision
) TO service_role;
