-- ============================================================================
-- Migration: Completed Final State Lock, Application Deadline Guard, & Delete Team
-- ============================================================================

-- 1. Update update_team_status() with Completed final-state lock & application_deadline guard (WIB)
CREATE OR REPLACE FUNCTION public.update_team_status(
    p_team_id bigint,
    p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_team record;
    v_today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_status NOT IN ('open', 'closed', 'completed') THEN
        RAISE EXCEPTION 'Status tim harus open, closed, atau completed' USING ERRCODE = '22023';
    END IF;

    SELECT id, created_by, status, application_deadline
    INTO v_team
    FROM public.teams
    WHERE id = p_team_id
    FOR UPDATE;

    IF v_team IS NULL OR v_team.created_by <> v_user_id THEN
        RAISE EXCEPTION 'Tim tidak ditemukan atau Anda bukan Ketua Tim' USING ERRCODE = '42501';
    END IF;

    IF v_team.status = 'completed' THEN
        RAISE EXCEPTION 'Status Completed bersifat final dan tidak dapat diubah kembali.' USING ERRCODE = '22023';
    END IF;

    IF p_status = 'open'
       AND v_team.application_deadline IS NOT NULL
       AND v_today_wib > v_team.application_deadline THEN
        RAISE EXCEPTION 'Deadline lamaran (%) telah berakhir. Status tidak dapat diubah menjadi Open.', v_team.application_deadline USING ERRCODE = '22023';
    END IF;

    UPDATE public.teams
    SET status = p_status,
        updated_at = now()
    WHERE id = p_team_id;

    RETURN jsonb_build_object('team_id', p_team_id, 'status', p_status);
END;
$function$;

REVOKE ALL ON FUNCTION public.update_team_status(bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_team_status(bigint, text) TO authenticated;

-- 2. Trigger function: block updates on completed teams
CREATE OR REPLACE FUNCTION public.guard_completed_team_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
    IF OLD.status = 'completed' THEN
        RAISE EXCEPTION 'Tim yang sudah berstatus Completed bersifat final dan tidak dapat diedit lagi.' USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_completed_team_update ON public.teams;
CREATE TRIGGER trg_guard_completed_team_update
    BEFORE UPDATE ON public.teams
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_completed_team_update();

-- 3. Trigger function: block mutations on child tables when team is completed (except during delete_team cascade)
CREATE OR REPLACE FUNCTION public.guard_completed_team_child_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
    v_team_id bigint;
    v_status text;
BEGIN
    IF current_setting('teamlab.deleting_team', true) = '1' THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    v_team_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.team_id ELSE NEW.team_id END;
    SELECT status INTO v_status FROM public.teams WHERE id = v_team_id;

    IF v_status = 'completed' THEN
        RAISE EXCEPTION 'Tim yang sudah berstatus Completed bersifat final dan tidak dapat dimodifikasi lagi.' USING ERRCODE = '22023';
    END IF;

    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_completed_team_goals ON public.team_goals;
CREATE TRIGGER trg_guard_completed_team_goals
    BEFORE INSERT OR UPDATE OR DELETE ON public.team_goals
    FOR EACH ROW EXECUTE FUNCTION public.guard_completed_team_child_mutation();

DROP TRIGGER IF EXISTS trg_guard_completed_team_positions ON public.team_positions;
CREATE TRIGGER trg_guard_completed_team_positions
    BEFORE INSERT OR UPDATE OR DELETE ON public.team_positions
    FOR EACH ROW EXECUTE FUNCTION public.guard_completed_team_child_mutation();

DROP TRIGGER IF EXISTS trg_guard_completed_team_members ON public.team_members;
CREATE TRIGGER trg_guard_completed_team_members
    BEFORE INSERT OR UPDATE OR DELETE ON public.team_members
    FOR EACH ROW EXECUTE FUNCTION public.guard_completed_team_child_mutation();

DROP TRIGGER IF EXISTS trg_guard_completed_team_contacts ON public.team_private_contacts;
CREATE TRIGGER trg_guard_completed_team_contacts
    BEFORE INSERT OR UPDATE OR DELETE ON public.team_private_contacts
    FOR EACH ROW EXECUTE FUNCTION public.guard_completed_team_child_mutation();

DROP TRIGGER IF EXISTS trg_guard_completed_team_invitations ON public.team_invitations;
CREATE TRIGGER trg_guard_completed_team_invitations
    BEFORE INSERT OR UPDATE OR DELETE ON public.team_invitations
    FOR EACH ROW EXECUTE FUNCTION public.guard_completed_team_child_mutation();

-- 4. RPC: delete_team (Leader only, permanent cascade delete)
CREATE OR REPLACE FUNCTION public.delete_team(p_team_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_team record;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    SELECT id, created_by, name
    INTO v_team
    FROM public.teams
    WHERE id = p_team_id
    FOR UPDATE;

    IF v_team IS NULL OR v_team.created_by <> v_user_id THEN
        RAISE EXCEPTION 'Hanya Ketua Tim yang dapat menghapus tim ini' USING ERRCODE = '42501';
    END IF;

    PERFORM set_config('teamlab.deleting_team', '1', true);

    DELETE FROM public.teams WHERE id = p_team_id;

    RETURN jsonb_build_object('deleted', true, 'team_id', p_team_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_team(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_team(bigint) TO authenticated;
