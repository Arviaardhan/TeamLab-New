-- ============================================================
-- TeamLab Sprint 1 Security Migration A: RLS, GRANT Hardening, & Capacity RPC
-- Scope :
--   1. Cabut REFERENCES, TRIGGER, TRUNCATE dari anon & authenticated pada seluruh 9 tabel public.
--   2. Berikan GRANT SELECT minimal ke authenticated untuk teams, team_positions, position_skills.
--   3. Tambahkan RLS SELECT berbasis visibilitas untuk teams, team_positions, position_skills.
--   4. Tambahkan RPC agregasi kapasitas get_team_position_capacities() tanpa membuka tabel team_members.
--   5. Pertahankan profiles, skills, profile_skills apa adanya.
--   6. team_private_contacts, team_members, dan applications tetap 100% fail-closed (0 CRUD GRANT, 0 policy).
-- ============================================================

-- 1. Hardening privilege: cabut REFERENCES, TRIGGER, dan TRUNCATE dari anon & authenticated
-- Catatan:
-- - Mencabut TRIGGER pada tabel hanya mencegah anon/authenticated menjalankan CREATE TRIGGER,
--   dan TIDAK memengaruhi eksekusi trigger yang sudah terpasang.
-- - Mencabut REFERENCES tidak memengaruhi operasi query/FK yang sudah ada.
-- - Mencabut TRUNCATE menutup celah bypass RLS di level PostgreSQL.
REVOKE REFERENCES, TRIGGER, TRUNCATE ON TABLE
  public.profiles,
  public.skills,
  public.profile_skills,
  public.teams,
  public.team_private_contacts,
  public.team_positions,
  public.position_skills,
  public.team_members,
  public.applications
FROM anon, authenticated;

-- 2. GRANT SELECT minimal untuk authenticated (tanpa INSERT/UPDATE/DELETE & tanpa sequence GRANT)
-- Catatan:
-- - public.teams aman memakai table-level GRANT SELECT karena whatsapp_link terisolasi di
--   public.team_private_contacts (fail-closed), sementara resource_link tetap dapat dibaca.
-- - Kompatibel penuh dengan Supabase Data API (termasuk select('*') dan nested joins).
GRANT SELECT ON TABLE public.teams TO authenticated;
GRANT SELECT ON TABLE public.team_positions TO authenticated;
GRANT SELECT ON TABLE public.position_skills TO authenticated;

-- 3. RLS Policies: public.teams (open untuk semua authenticated; closed/completed hanya pemilik)
CREATE POLICY "Authenticated users can view open or own teams"
  ON public.teams
  FOR SELECT
  TO authenticated
  USING (
    status = 'open'
    OR created_by = (SELECT auth.uid())
  );

-- 4. RLS Policies: public.team_positions (mengikuti visibilitas tim)
CREATE POLICY "Authenticated users can view positions of visible teams"
  ON public.team_positions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.teams t
      WHERE t.id = team_positions.team_id
        AND (t.status = 'open' OR t.created_by = (SELECT auth.uid()))
    )
  );

-- 5. RLS Policies: public.position_skills (mengikuti visibilitas tim)
CREATE POLICY "Authenticated users can view position skills of visible teams"
  ON public.position_skills
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.team_positions tp
      JOIN public.teams t ON t.id = tp.team_id
      WHERE tp.id = position_skills.position_id
        AND (t.status = 'open' OR t.created_by = (SELECT auth.uid()))
    )
  );

-- 6. RPC agregasi kapasitas posisi untuk Search Teams tanpa membuka tabel public.team_members
--    Hanya mengembalikan angka agregat (tanpa profile_id / data pribadi anggota).
--    Hanya menghitung anggota non-leader berstatus provisional & active.
CREATE OR REPLACE FUNCTION public.get_team_position_capacities(
  p_team_ids bigint[]
)
RETURNS TABLE (
  team_id bigint,
  position_id bigint,
  required_members integer,
  filled_slots integer,
  remaining_slots integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  -- Pastikan pengguna sudah login
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  -- Validasi input array (cegah query kosong & batasi ukuran anti-DoS)
  IF p_team_ids IS NULL OR cardinality(p_team_ids) = 0 THEN
    RETURN;
  END IF;

  IF cardinality(p_team_ids) > 100 THEN
    RAISE EXCEPTION 'Maximum 100 team_ids allowed per request' USING ERRCODE = '22023';
  END IF;

  -- Kembalikan agregat kapasitas hanya untuk tim yang boleh dilihat pengguna
  RETURN QUERY
  SELECT
    tp.team_id,
    tp.id AS position_id,
    tp.required_members,
    COUNT(tm.id)::integer AS filled_slots,
    GREATEST(tp.required_members - COUNT(tm.id)::integer, 0)::integer AS remaining_slots
  FROM public.team_positions tp
  JOIN public.teams t
    ON t.id = tp.team_id
  LEFT JOIN public.team_members tm
    ON tm.team_id = tp.team_id
   AND tm.position_id = tp.id
   AND tm.is_leader = false
   AND tm.member_status IN ('provisional', 'active')
  WHERE tp.team_id = ANY (p_team_ids)
    AND (t.status = 'open' OR t.created_by = v_user_id)
  GROUP BY tp.team_id, tp.id, tp.required_members
  ORDER BY tp.team_id, tp.id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_team_position_capacities(bigint[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_position_capacities(bigint[])
  TO authenticated;
