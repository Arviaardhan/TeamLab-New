-- ============================================================================
-- Migration: Member Read-Only Access (team_members SELECT) &
-- Private WhatsApp Contact RPC for Official Active Members of Finalized Teams
-- ============================================================================

-- 1. Allow official active members to view other official active members of the same team
--    Uses existing SECURITY DEFINER helper public.is_active_team_member(team_id) -> zero RLS recursion
DROP POLICY IF EXISTS team_members_select_by_active_member ON public.team_members;
CREATE POLICY team_members_select_by_active_member
    ON public.team_members
    FOR SELECT
    TO authenticated
    USING (
        member_status = 'active'::text
        AND public.is_active_team_member(team_id)
    );

-- 2. RPC: get_team_private_contact_for_member
--    Returns WhatsApp link ONLY for team leader OR active official member of a finalized team.
--    team_private_contacts table remains fail-closed (no direct table SELECT grant).
CREATE OR REPLACE FUNCTION public.get_team_private_contact_for_member(p_team_id bigint)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_team record;
    v_is_official_member boolean := false;
    v_whatsapp_link text;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    SELECT id, created_by, recruitment_finalized_at
    INTO v_team
    FROM public.teams
    WHERE id = p_team_id;

    IF v_team IS NULL THEN
        RETURN NULL;
    END IF;

    IF v_team.created_by <> v_user_id THEN
        IF v_team.recruitment_finalized_at IS NULL THEN
            RAISE EXCEPTION 'Kontak privat tim hanya tersedia setelah rekrutmen difinalisasi' USING ERRCODE = '42501';
        END IF;

        SELECT EXISTS (
            SELECT 1
            FROM public.team_members tm
            WHERE tm.team_id = p_team_id
              AND tm.profile_id = v_user_id
              AND tm.member_status = 'active'
        )
        INTO v_is_official_member;

        IF NOT v_is_official_member THEN
            RAISE EXCEPTION 'Hanya anggota resmi tim ini yang dapat mengakses kontak privat' USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT tpc.whatsapp_link
    INTO v_whatsapp_link
    FROM public.team_private_contacts tpc
    WHERE tpc.team_id = p_team_id;

    RETURN v_whatsapp_link;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_team_private_contact_for_member(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_private_contact_for_member(bigint) TO authenticated;
