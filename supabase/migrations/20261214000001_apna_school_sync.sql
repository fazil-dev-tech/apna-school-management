-- ============================================
-- APNA SCHOOL - Supabase Realtime & Offline Sync Schema
-- ============================================

-- Metadata table for global reset epochs across devices
CREATE TABLE IF NOT EXISTS public.sync_meta (
  id TEXT PRIMARY KEY,
  reset_epoch BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.sync_meta (id, reset_epoch, updated_at)
VALUES ('global', 0, now())
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.sync_meta ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow anon read sync_meta" ON public.sync_meta;
CREATE POLICY "Allow anon read sync_meta" ON public.sync_meta
  FOR SELECT TO anon, authenticated USING (true);

DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'users',
    'academic_years',
    'classes',
    'sections',
    'students',
    'faculty',
    'subjects',
    'subject_assignments',
    'assessment_types',
    'marks',
    'marks_history',
    'attendance',
    'fee_structure',
    'fees',
    'fee_receipts',
    'circulars',
    'notifications',
    'timetable',
    'settings',
    'audit_log',
    'pdf_templates'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('
      CREATE TABLE IF NOT EXISTS public.%I (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        deleted_at TIMESTAMPTZ NULL
      );
    ', tbl);

    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (updated_at);', 'idx_' || tbl || '_updated_at', tbl);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (deleted_at) WHERE deleted_at IS NOT NULL;', 'idx_' || tbl || '_deleted_at', tbl);
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL;', tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Allow anon all %s" ON public.%I;', tbl, tbl);
    EXECUTE format('
      CREATE POLICY "Allow anon all %s" ON public.%I
      FOR ALL TO anon, authenticated
      USING (true)
      WITH CHECK (true);
    ', tbl, tbl);

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sync_meta'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sync_meta;
  END IF;
END $$;

ALTER TABLE public.sync_meta REPLICA IDENTITY FULL;

-- Last-write-wins batch upsert/delete RPC (with tombstone support)
CREATE OR REPLACE FUNCTION public.sync_push_batch(items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item JSONB;
  tbl TEXT;
  rec_id TEXT;
  rec_data JSONB;
  rec_updated TIMESTAMPTZ;
  rec_deleted TIMESTAMPTZ;
  allowed_tables TEXT[] := ARRAY[
    'users', 'academic_years', 'classes', 'sections', 'students', 'faculty',
    'subjects', 'subject_assignments', 'assessment_types', 'marks', 'marks_history',
    'attendance', 'fee_structure', 'fees', 'fee_receipts', 'circulars',
    'notifications', 'timetable', 'settings', 'audit_log', 'pdf_templates'
  ];
  applied INT := 0;
  skipped INT := 0;
BEGIN
  IF items IS NULL OR jsonb_typeof(items) <> 'array' THEN
    RETURN jsonb_build_object('applied', 0, 'skipped', 0);
  END IF;

  FOR item IN SELECT * FROM jsonb_array_elements(items) LOOP
    tbl := item->>'table';
    IF NOT (tbl = ANY(allowed_tables)) THEN
      RAISE EXCEPTION 'Invalid sync table: %', tbl;
    END IF;

    rec_id := item->>'id';
    rec_data := COALESCE(item->'data', jsonb_build_object('id', rec_id));
    rec_updated := COALESCE((item->>'updated_at')::timestamptz, now());
    rec_deleted := CASE
      WHEN item ? 'deleted_at' AND item->>'deleted_at' IS NOT NULL AND item->>'deleted_at' <> ''
      THEN (item->>'deleted_at')::timestamptz
      ELSE NULL
    END;

    EXECUTE format('
      INSERT INTO public.%I (id, data, updated_at, deleted_at)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO UPDATE
      SET data = EXCLUDED.data,
          updated_at = EXCLUDED.updated_at,
          deleted_at = EXCLUDED.deleted_at
      WHERE public.%I.updated_at <= EXCLUDED.updated_at;
    ', tbl, tbl)
    USING rec_id, rec_data, rec_updated, rec_deleted;

    IF FOUND THEN
      applied := applied + 1;
    ELSE
      skipped := skipped + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('applied', applied, 'skipped', skipped);
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_push_batch(JSONB) TO anon, authenticated;

-- Atomic server-side wipe for Admin Reset / Clear All
CREATE OR REPLACE FUNCTION public.reset_all_data()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_epoch BIGINT;
BEGIN
  TRUNCATE TABLE
    public.users,
    public.academic_years,
    public.classes,
    public.sections,
    public.students,
    public.faculty,
    public.subjects,
    public.subject_assignments,
    public.assessment_types,
    public.marks,
    public.marks_history,
    public.attendance,
    public.fee_structure,
    public.fees,
    public.fee_receipts,
    public.circulars,
    public.notifications,
    public.timetable,
    public.settings,
    public.audit_log,
    public.pdf_templates;

  UPDATE public.sync_meta
  SET reset_epoch = reset_epoch + 1,
      updated_at = now()
  WHERE id = 'global'
  RETURNING reset_epoch INTO new_epoch;

  RETURN new_epoch;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_all_data() TO anon, authenticated;
