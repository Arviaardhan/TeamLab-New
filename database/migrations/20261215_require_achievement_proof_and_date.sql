-- ============================================================================
-- Migration: Require proof_url & competition_date > competition_deadline
-- on public.upsert_team_achievement()
-- ============================================================================

CREATE OR REPLACE FUNCTION public.upsert_team_achievement(
    p_team_id bigint,
    p_competition_name text,
    p_achievement_type text,
    p_custom_label text DEFAULT NULL::text,
    p_competition_date date DEFAULT NULL::date,
    p_proof_url text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_team record;
    v_comp_deadline date;
    v_comp_name text;
    v_type text;
    v_custom text;
    v_proof text;
    v_row public.team_achievements%ROWTYPE;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    SELECT t.id, t.created_by, t.status, t.competition_deadline, t.deadline
    INTO v_team
    FROM public.teams t
    WHERE t.id = p_team_id
    FOR UPDATE;

    IF v_team IS NULL OR v_team.created_by <> v_user_id THEN
        RAISE EXCEPTION 'Hanya ketua tim yang dapat mencatat atau memperbarui hasil kompetisi' USING ERRCODE = '42501';
    END IF;

    IF v_team.status <> 'completed' THEN
        RAISE EXCEPTION 'Hasil kompetisi hanya dapat dicatat setelah status tim menjadi completed' USING ERRCODE = '22023';
    END IF;

    v_comp_deadline := COALESCE(v_team.competition_deadline, v_team.deadline::date);
    IF v_comp_deadline IS NULL THEN
        RAISE EXCEPTION 'Deadline lomba (Competition Deadline) belum diatur. Lengkapi informasi tim terlebih dahulu sebelum mencatat hasil.' USING ERRCODE = '22023';
    END IF;

    IF p_competition_date IS NULL THEN
        RAISE EXCEPTION 'Tanggal kompetisi wajib diisi' USING ERRCODE = '22023';
    END IF;

    IF p_competition_date <= v_comp_deadline THEN
        RAISE EXCEPTION 'Tanggal kompetisi harus setelah deadline lomba (%).', v_comp_deadline USING ERRCODE = '22023';
    END IF;

    v_comp_name := btrim(COALESCE(p_competition_name, ''));
    IF length(v_comp_name) = 0 THEN
        RAISE EXCEPTION 'Nama kompetisi wajib diisi' USING ERRCODE = '22023';
    END IF;

    v_type := lower(btrim(COALESCE(p_achievement_type, '')));
    IF v_type NOT IN ('juara_1', 'juara_2', 'juara_3', 'top_3', 'top_5', 'top_10', 'finalist', 'participant', 'other') THEN
        RAISE EXCEPTION 'Jenis pencapaian tidak valid' USING ERRCODE = '22023';
    END IF;

    IF v_type = 'other' THEN
        v_custom := NULLIF(btrim(COALESCE(p_custom_label, '')), '');
        IF v_custom IS NULL THEN
            RAISE EXCEPTION 'Label pencapaian kustom wajib diisi untuk pilihan Other' USING ERRCODE = '22023';
        END IF;
    ELSE
        v_custom := NULL;
    END IF;

    v_proof := NULLIF(btrim(COALESCE(p_proof_url, '')), '');
    IF v_proof IS NULL THEN
        RAISE EXCEPTION 'Tautan bukti / pengumuman wajib diisi' USING ERRCODE = '22023';
    END IF;
    IF v_proof !~* '^https?://' THEN
        RAISE EXCEPTION 'Tautan bukti / pengumuman harus diawali http:// atau https://' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.team_achievements (
        team_id, competition_name, achievement_type, custom_achievement_label,
        competition_date, proof_url, recorded_by, updated_at
    )
    VALUES (
        p_team_id, v_comp_name, v_type, v_custom,
        p_competition_date, v_proof, v_user_id, now()
    )
    ON CONFLICT (team_id) DO UPDATE
    SET competition_name = EXCLUDED.competition_name,
        achievement_type = EXCLUDED.achievement_type,
        custom_achievement_label = EXCLUDED.custom_achievement_label,
        competition_date = EXCLUDED.competition_date,
        proof_url = EXCLUDED.proof_url,
        recorded_by = v_user_id,
        updated_at = now()
    RETURNING * INTO v_row;

    RETURN jsonb_build_object(
        'id', v_row.id,
        'team_id', v_row.team_id,
        'achievement_type', v_row.achievement_type,
        'competition_date', v_row.competition_date,
        'updated_at', v_row.updated_at
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.upsert_team_achievement(bigint, text, text, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_team_achievement(bigint, text, text, text, date, text) TO authenticated;
