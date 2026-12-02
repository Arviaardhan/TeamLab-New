-- ============================================================
-- TeamLab Migration: Enforce Active Skills in create_team_with_leader()
-- Scope :
--   1. Memperbarui validasi skill_ids agar hanya menerima public.skills dengan is_active = true.
--   2. Memisahkan pengecekan jsonb_typeof(p_positions) <> 'array' sebelum jsonb_array_length()
--      agar jsonb_array_length() tidak pernah dipanggil pada nilai non-array.
--   3. Mempertahankan signature 9 parameter, transaksi atomik, SECURITY DEFINER,
--      SET search_path = '', REVOKE ALL FROM PUBLIC, anon, dan GRANT EXECUTE TO authenticated.
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_team_with_leader(
  p_name text,
  p_description text,
  p_competition_name text,
  p_competition_category text,
  p_registration_link text DEFAULT NULL,
  p_deadline timestamptz DEFAULT NULL,
  p_positions jsonb DEFAULT '[]'::jsonb,
  p_whatsapp_link text DEFAULT NULL,
  p_resource_link text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_team_id bigint;
  v_pos jsonb;
  v_position_id bigint;
  v_role_name text;
  v_pos_desc text;
  v_req_raw text;
  v_required_members integer;
  v_skill_elem jsonb;
  v_skill_raw text;
  v_skill_id bigint;
  v_reg_link text;
  v_whatsapp_link text;
  v_resource_link text;
BEGIN
  -- 1. Pastikan pengguna sudah login (identitas mutlak dari auth.uid())
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  -- 2. Pastikan profil pengguna tersedia di public.profiles
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    RAISE EXCEPTION 'User profile not found' USING ERRCODE = '23503';
  END IF;

  -- 3. Validasi input wajib tim (tidak boleh NULL atau hanya whitespace)
  IF p_name IS NULL OR length(btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Team name is required' USING ERRCODE = '22023';
  END IF;
  IF p_description IS NULL OR length(btrim(p_description)) = 0 THEN
    RAISE EXCEPTION 'Team description is required' USING ERRCODE = '22023';
  END IF;
  IF p_competition_name IS NULL OR length(btrim(p_competition_name)) = 0 THEN
    RAISE EXCEPTION 'Competition name is required' USING ERRCODE = '22023';
  END IF;
  IF p_competition_category IS NULL OR length(btrim(p_competition_category)) = 0 THEN
    RAISE EXCEPTION 'Competition category is required' USING ERRCODE = '22023';
  END IF;

  -- 4. Normalisasi & validasi tautan opsional (NULL/kosong diperbolehkan; jika diisi wajib http:// atau https://)
  v_reg_link := NULLIF(btrim(COALESCE(p_registration_link, '')), '');
  IF v_reg_link IS NOT NULL AND v_reg_link !~* '^https?://' THEN
    RAISE EXCEPTION 'registration_link must start with http:// or https://' USING ERRCODE = '22023';
  END IF;

  v_whatsapp_link := NULLIF(btrim(COALESCE(p_whatsapp_link, '')), '');
  IF v_whatsapp_link IS NOT NULL AND v_whatsapp_link !~* '^https?://' THEN
    RAISE EXCEPTION 'whatsapp_link must start with http:// or https://' USING ERRCODE = '22023';
  END IF;

  v_resource_link := NULLIF(btrim(COALESCE(p_resource_link, '')), '');
  IF v_resource_link IS NOT NULL AND v_resource_link !~* '^https?://' THEN
    RAISE EXCEPTION 'resource_link must start with http:// or https://' USING ERRCODE = '22023';
  END IF;

  -- 5. Validasi daftar posisi (cek tipe array terpisah sebelum memanggil jsonb_array_length)
  IF p_positions IS NULL OR jsonb_typeof(p_positions) <> 'array' THEN
    RAISE EXCEPTION 'p_positions must be a JSON array' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_positions) < 1 THEN
    RAISE EXCEPTION 'At least one team position is required' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_positions) > 20 THEN
    RAISE EXCEPTION 'Maximum 20 positions allowed per team' USING ERRCODE = '22023';
  END IF;

  -- 6. Buat record public.teams (created_by selalu dari auth.uid(); resource_link disimpan di sini)
  INSERT INTO public.teams (
    created_by,
    name,
    description,
    competition_name,
    competition_category,
    registration_link,
    resource_link,
    deadline,
    status
  )
  VALUES (
    v_user_id,
    btrim(p_name),
    btrim(p_description),
    btrim(p_competition_name),
    btrim(p_competition_category),
    v_reg_link,
    v_resource_link,
    p_deadline,
    'open'
  )
  RETURNING id INTO v_team_id;

  -- 7. Simpan whatsapp_link ke tabel privat public.team_private_contacts jika diisi
  IF v_whatsapp_link IS NOT NULL THEN
    INSERT INTO public.team_private_contacts (team_id, whatsapp_link)
    VALUES (v_team_id, v_whatsapp_link);
  END IF;

  -- 8. Buat record ketua pada public.team_members (konsisten dengan seluruh CHECK constraint)
  INSERT INTO public.team_members (
    team_id,
    profile_id,
    position_id,
    is_leader,
    member_status,
    finalized_at
  )
  VALUES (
    v_team_id,
    v_user_id,
    NULL,
    true,
    'active',
    NULL
  );

  -- 9. Buat seluruh public.team_positions & public.position_skills secara atomik
  FOR v_pos IN SELECT * FROM jsonb_array_elements(p_positions)
  LOOP
    IF jsonb_typeof(v_pos) <> 'object' THEN
      RAISE EXCEPTION 'Each position must be a JSON object' USING ERRCODE = '22023';
    END IF;

    -- Validasi role_name (wajib string tidak kosong/whitespace)
    IF NOT (v_pos ? 'role_name') OR jsonb_typeof(v_pos -> 'role_name') <> 'string' THEN
      RAISE EXCEPTION 'Position role_name must be a non-empty string' USING ERRCODE = '22023';
    END IF;
    v_role_name := btrim(v_pos ->> 'role_name');
    IF length(v_role_name) = 0 THEN
      RAISE EXCEPTION 'Position role_name cannot be blank' USING ERRCODE = '22023';
    END IF;

    -- Validasi duplikasi role_name (case-insensitive & trimmed) dalam tim yang sama
    IF EXISTS (
      SELECT 1
      FROM public.team_positions tp
      WHERE tp.team_id = v_team_id
        AND lower(btrim(tp.role_name)) = lower(v_role_name)
    ) THEN
      RAISE EXCEPTION 'Duplicate position role_name: %', v_role_name USING ERRCODE = '23505';
    END IF;

    -- Validasi description opsional
    IF v_pos ? 'description' AND jsonb_typeof(v_pos -> 'description') NOT IN ('string', 'null') THEN
      RAISE EXCEPTION 'Position description must be a string or null' USING ERRCODE = '22023';
    END IF;
    v_pos_desc := NULLIF(btrim(COALESCE(v_pos ->> 'description', '')), '');

    -- Validasi required_members (bilangan bulat positif 1..50; default 1 jika tidak dikirim/null)
    IF NOT (v_pos ? 'required_members') OR jsonb_typeof(v_pos -> 'required_members') = 'null' THEN
      v_required_members := 1;
    ELSIF jsonb_typeof(v_pos -> 'required_members') <> 'number' THEN
      RAISE EXCEPTION 'Position required_members must be an integer' USING ERRCODE = '22023';
    ELSE
      v_req_raw := v_pos ->> 'required_members';
      IF v_req_raw !~ '^[1-9][0-9]*$' OR length(v_req_raw) > 2 THEN
        RAISE EXCEPTION 'Position required_members must be an integer between 1 and 50' USING ERRCODE = '22023';
      END IF;
      v_required_members := v_req_raw::integer;
      IF v_required_members < 1 OR v_required_members > 50 THEN
        RAISE EXCEPTION 'Position required_members must be an integer between 1 and 50' USING ERRCODE = '22023';
      END IF;
    END IF;

    INSERT INTO public.team_positions (team_id, role_name, description, required_members)
    VALUES (v_team_id, v_role_name, v_pos_desc, v_required_members)
    RETURNING id INTO v_position_id;

    -- Validasi & insert skill_ids (cek tipe array terpisah sebelum memanggil jsonb_array_length; wajib is_active = true)
    IF v_pos ? 'skill_ids' AND jsonb_typeof(v_pos -> 'skill_ids') <> 'null' THEN
      IF jsonb_typeof(v_pos -> 'skill_ids') <> 'array' THEN
        RAISE EXCEPTION 'Position skill_ids must be an array of skill IDs' USING ERRCODE = '22023';
      END IF;
      IF jsonb_array_length(v_pos -> 'skill_ids') > 20 THEN
        RAISE EXCEPTION 'Maximum 20 skills allowed per position' USING ERRCODE = '22023';
      END IF;

      FOR v_skill_elem IN SELECT * FROM jsonb_array_elements(v_pos -> 'skill_ids')
      LOOP
        IF jsonb_typeof(v_skill_elem) <> 'number' THEN
          RAISE EXCEPTION 'Each skill_id must be a positive integer' USING ERRCODE = '22023';
        END IF;
        v_skill_raw := v_skill_elem #>> '{}';
        IF v_skill_raw !~ '^[1-9][0-9]*$' OR length(v_skill_raw) > 18 THEN
          RAISE EXCEPTION 'Each skill_id must be a positive integer' USING ERRCODE = '22023';
        END IF;
        v_skill_id := v_skill_raw::bigint;

        IF NOT EXISTS (
          SELECT 1
          FROM public.skills s
          WHERE s.id = v_skill_id
            AND s.is_active = true
        ) THEN
          RAISE EXCEPTION 'Active skill ID not found: %', v_skill_id USING ERRCODE = '23503';
        END IF;

        INSERT INTO public.position_skills (position_id, skill_id)
        VALUES (v_position_id, v_skill_id)
        ON CONFLICT (position_id, skill_id) DO NOTHING;
      END LOOP;
    END IF;
  END LOOP;

  RETURN v_team_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_team_with_leader(text, text, text, text, text, timestamptz, jsonb, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_team_with_leader(text, text, text, text, text, timestamptz, jsonb, text, text)
  TO authenticated;