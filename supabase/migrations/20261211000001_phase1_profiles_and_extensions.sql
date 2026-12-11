-- ============================================================================
-- ViralLens Phase 1: Supabase Foundation, Extensions & User Profiles
-- ============================================================================
-- This migration establishes:
--   1. Required PostgreSQL extensions (pgcrypto, vector) for Phase 1+
--   2. public.profiles table linked 1:1 to auth.users
--   3. Automatic profile provisioning on user signup via trigger
--   4. Automatic updated_at timestamp maintenance
--   5. Strict Row Level Security (RLS) policies for user-owned profile access
-- ============================================================================

-- 1. Extensions
-- pgcrypto provides cryptographic helpers & gen_random_uuid().
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enable pgvector now so future RAG phases (document chunks & embeddings)
-- can add vector columns without altering extension state later.
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Profiles Table
-- Linked 1:1 to auth.users(id). ON DELETE CASCADE ensures profile cleanup
-- whenever a user is deleted from Supabase Auth.
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT profiles_email_not_empty CHECK (char_length(trim(email)) > 0)
);

COMMENT ON TABLE public.profiles IS
  'Application-level user profile linked 1:1 to Supabase auth.users.';

-- Index on email for fast administrative/lookup queries without scanning.
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (email);

-- 3. Automatic updated_at Trigger
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. Automatic Profile Creation on Auth Signup
-- Uses SECURITY DEFINER so the trigger can insert into public.profiles even
-- before the new user has an active RLS session. search_path is pinned to
-- public to prevent search_path hijacking.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 5. Row Level Security (RLS)
-- Enforce strict per-user isolation: users can only read and update their own
-- profile row. Client-side INSERT and DELETE are intentionally omitted because
-- profile lifecycle is governed by auth.users triggers and cascading deletes.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
