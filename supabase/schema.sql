-- =============================================================================
-- LITERASI AI (PWA) — COMPLETE MIGRATION SCHEMA (PostgreSQL / Supabase)
-- =============================================================================
-- Daftar tabel disesuaikan dengan struktur database aktif:
--   1. ai_declarations
--   2. attempts
--   3. classes
--   4. lab_items
--   5. module_chunks
--   6. module_progress
--   7. modules
--   8. profiles
--   9. quiz_questions
--  10. vendors
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. TABEL UTAMA
CREATE TABLE IF NOT EXISTS public.classes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  code        TEXT NOT NULL UNIQUE,
  lecturer_id UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name  TEXT NOT NULL DEFAULT '',
  role       TEXT NOT NULL DEFAULT 'mahasiswa' CHECK (role IN ('mahasiswa', 'dosen')),
  class_id   UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'classes_lecturer_id_fkey'
  ) THEN
    ALTER TABLE public.classes
      ADD CONSTRAINT classes_lecturer_id_fkey
      FOREIGN KEY (lecturer_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.vendors (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL UNIQUE,
  category   TEXT NOT NULL DEFAULT '',
  contact    TEXT NOT NULL DEFAULT '',
  notes      TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.modules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number      INTEGER NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  dimension   TEXT NOT NULL CHECK (dimension IN ('paham', 'gunakan', 'evaluasi', 'etika')),
  cover_url   TEXT,
  popular     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.module_chunks (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id  UUID NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  page       INTEGER NOT NULL,
  content    TEXT NOT NULL,
  fts        TSVECTOR GENERATED ALWAYS AS (to_tsvector('simple', coalesce(content, ''))) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (module_id, page)
);

CREATE INDEX IF NOT EXISTS idx_module_chunks_fts ON public.module_chunks USING GIN (fts);
CREATE INDEX IF NOT EXISTS idx_module_chunks_module ON public.module_chunks (module_id);

CREATE TABLE IF NOT EXISTS public.module_progress (
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  module_id    UUID NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, module_id)
);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dimension   TEXT NOT NULL CHECK (dimension IN ('paham', 'gunakan', 'evaluasi', 'etika')),
  difficulty  TEXT NOT NULL DEFAULT 'mudah' CHECK (difficulty IN ('mudah', 'sedang', 'sulit')),
  question    TEXT NOT NULL,
  options     JSONB NOT NULL,
  answer      INTEGER NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lab_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL,
  prompt     TEXT NOT NULL DEFAULT '',
  statement  TEXT NOT NULL DEFAULT '',
  ai_answer  TEXT NOT NULL DEFAULT '',
  errors     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.attempts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('kuis', 'lab')),
  dimension  TEXT NOT NULL CHECK (dimension IN ('paham', 'gunakan', 'evaluasi', 'etika')),
  score      INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  ref        TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attempts_user ON public.attempts (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_declarations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id      UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  task_title    TEXT NOT NULL,
  tool_used     TEXT NOT NULL,
  purpose       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
  lecturer_note TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_declarations_user ON public.ai_declarations (user_id, created_at DESC);

-- 2. FUNGSI & TRIGGER
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    'mahasiswa'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.search_chunks(q TEXT, k INTEGER DEFAULT 6)
RETURNS TABLE (
  id            UUID,
  module_id     UUID,
  module_number INTEGER,
  module_title  TEXT,
  page          INTEGER,
  content       TEXT,
  rank          REAL
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    mc.id,
    mc.module_id,
    m.number AS module_number,
    m.title  AS module_title,
    mc.page,
    mc.content,
    ts_rank(mc.fts, to_tsquery('simple', q)) AS rank
  FROM public.module_chunks mc
  JOIN public.modules m ON m.id = mc.module_id
  WHERE mc.fts @@ to_tsquery('simple', q)
  ORDER BY rank DESC, m.number ASC, mc.page ASC
  LIMIT GREATEST(1, LEAST(k, 20));
$$;

-- 3. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.ai_declarations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_items       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_chunks   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors         ENABLE ROW LEVEL SECURITY;

CREATE POLICY "modules_select_auth" ON public.modules
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "module_chunks_select_auth" ON public.module_chunks
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "quiz_questions_select_auth" ON public.quiz_questions
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "lab_items_select_auth" ON public.lab_items
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "vendors_select_auth" ON public.vendors
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "classes_select_auth" ON public.classes
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "classes_insert_dosen" ON public.classes
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dosen')
  );

CREATE POLICY "profiles_select_own_or_dosen" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dosen')
  );

CREATE POLICY "profiles_update_own_non_role" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY "module_progress_own" ON public.module_progress
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "attempts_select_own_or_dosen" ON public.attempts
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dosen')
  );

CREATE POLICY "attempts_insert_own" ON public.attempts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "declarations_select_own_or_dosen" ON public.ai_declarations
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dosen')
  );

CREATE POLICY "declarations_insert_own" ON public.ai_declarations
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "declarations_update_dosen" ON public.ai_declarations
  FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dosen')
  );
