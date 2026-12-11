-- ViralLens Phase 3: document processing state and owner-scoped text chunks.

ALTER TABLE public.documents
  DROP CONSTRAINT IF EXISTS documents_status_check;

ALTER TABLE public.documents
  ADD CONSTRAINT documents_status_check
  CHECK (status IN ('uploading', 'uploaded', 'processing', 'processed', 'failed'));

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS processing_error text,
  ADD COLUMN IF NOT EXISTS processing_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS pages_count integer,
  ADD COLUMN IF NOT EXISTS chunks_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pages_without_text integer[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS active_chunk_generation_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_id_user_id
  ON public.documents (id, user_id);

CREATE TABLE IF NOT EXISTS public.document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL,
  user_id uuid NOT NULL,
  generation_id uuid NOT NULL,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  content text NOT NULL CHECK (char_length(btrim(content)) > 0),
  page_start integer NOT NULL CHECK (page_start > 0),
  page_end integer NOT NULL CHECK (page_end >= page_start),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_chunks_document_owner_fkey
    FOREIGN KEY (document_id, user_id)
    REFERENCES public.documents (id, user_id)
    ON DELETE CASCADE,
  CONSTRAINT document_chunks_generation_index_key
    UNIQUE (document_id, generation_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_user_document
  ON public.document_chunks (user_id, document_id, generation_id, chunk_index);

CREATE INDEX IF NOT EXISTS idx_document_chunks_document_page
  ON public.document_chunks (document_id, page_start, page_end);

ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.document_chunks FROM anon, authenticated;
GRANT SELECT ON public.document_chunks TO authenticated;
GRANT ALL ON public.document_chunks TO service_role;

DROP POLICY IF EXISTS "Users can view their own document chunks"
  ON public.document_chunks;
CREATE POLICY "Users can view their own document chunks"
  ON public.document_chunks
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
