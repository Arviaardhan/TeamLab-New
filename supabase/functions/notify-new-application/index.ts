import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
}

function escapeHtml(str: unknown): string {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const resendApiKey = Deno.env.get('RESEND_API_KEY');

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
        return jsonResponse({ error: 'Server configuration incomplete' }, 500);
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
        return jsonResponse({ error: 'Missing Authorization header' }, 401);
    }

    // 1. Verifikasi JWT pemanggil
    const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
        return jsonResponse({ error: 'Invalid or expired JWT' }, 401);
    }
    const callerId = userData.user.id;

    let applicationId = 0;
    try {
        const body = await req.json();
        applicationId = Number(body?.application_id);
    } catch {
        return jsonResponse({ error: 'Invalid JSON body' }, 400);
    }
    if (!Number.isInteger(applicationId) || applicationId <= 0) {
        return jsonResponse({ error: 'Invalid application_id' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    // 2. Ambil detail lamaran, tim, posisi, dan pelamar
    const { data: appRow, error: appErr } = await admin
        .from('applications')
        .select(`
            id, team_id, position_id, applicant_id, status, created_at,
            teams ( id, created_by, name, competition_name ),
            team_positions ( id, role_name ),
            profiles:applicant_id ( first_name, last_name )
        `)
        .eq('id', applicationId)
        .maybeSingle();

    if (appErr) {
        console.error('[notify-new-application] Failed to load application:', appErr.message);
        return jsonResponse({ ok: false, error: 'Failed to load application data' }, 500);
    }
    if (!appRow) {
        return jsonResponse({ ok: false, error: 'Application not found' }, 404);
    }

    if (appRow.applicant_id !== callerId) {
        return jsonResponse({ error: 'Forbidden: caller is not the applicant' }, 403);
    }

    const team = Array.isArray(appRow.teams) ? appRow.teams[0] : appRow.teams;
    const position = Array.isArray(appRow.team_positions) ? appRow.team_positions[0] : appRow.team_positions;
    const applicant = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles;

    if (!team) {
        return jsonResponse({ error: 'Team not found' }, 404);
    }
    if (team.created_by === callerId) {
        return jsonResponse({ error: 'Cannot notify self-application' }, 400);
    }

    // 3. Atomic claim idempotensi via RPC
    const { data: claimRows, error: claimErr } = await admin.rpc('claim_email_notification_job', {
        p_application_id: applicationId,
        p_event_type: 'new_application',
        p_recipient_user_id: team.created_by,
        p_stale_seconds: 120,
    });

    if (claimErr || !Array.isArray(claimRows) || claimRows.length === 0) {
        return jsonResponse({ ok: false, error: 'Failed to claim notification job' }, 500);
    }

    const claim = claimRows[0];
    if (!claim.claimed) {
        return jsonResponse({ ok: true, idempotent: true, status: claim.current_status }, 200);
    }
    const logId = claim.log_id;

    // 4. Ambil email Ketua Tim dari Supabase Auth (server-side only)
    const { data: leaderAuth, error: leaderErr } = await admin.auth.admin.getUserById(team.created_by);
    if (leaderErr) {
        console.error('[notify-new-application] Failed to load team leader:', leaderErr.message);
        await admin
            .from('email_notification_logs')
            .update({ status: 'failed', error_message: 'Failed to load team leader' })
            .eq('id', logId);
        return jsonResponse({ ok: false, error: 'Failed to load team leader' }, 500);
    }
    const leaderEmail = leaderAuth?.user?.email;
    if (!leaderEmail) {
        await admin
            .from('email_notification_logs')
            .update({ status: 'failed', error_message: 'Leader email not found' })
            .eq('id', logId);
        return jsonResponse({ ok: false, error: 'Leader email not found' }, 404);
    }

    if (!resendApiKey) {
        await admin
            .from('email_notification_logs')
            .update({ status: 'failed', error_message: 'RESEND_API_KEY secret is not configured' })
            .eq('id', logId);
        return jsonResponse({ ok: false, error: 'RESEND_API_KEY not configured' }, 500);
    }

    const applicantName = `${applicant?.first_name || ''} ${applicant?.last_name || ''}`.trim() || 'Mahasiswa TeamLab';
    const roleName = position?.role_name || 'Anggota Tim';
    const submittedAt = new Date(appRow.created_at).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Jakarta',
    });

    const html = `
<!DOCTYPE html>
<html lang="id">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#1E293B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="padding:24px 28px;border-bottom:1px solid #F1F5F9;">
            <img src="https://teamlab.my.id/assets/logos/teamlab-logo.png" alt="TeamLab" height="32" style="display:block;height:32px;width:auto;">
            <span style="display:inline-block;margin-top:8px;font-size:12px;font-weight:700;color:#0F766E;letter-spacing:0.04em;">TEAMLAB — CONNECT SKILLS, BUILD TEAMS</span>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <h1 style="margin:0 0 10px;font-size:20px;font-weight:700;color:#0F172A;">Permintaan Bergabung Baru</h1>
            <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
              Halo Ketua Tim, ada mahasiswa yang mengajukan lamaran untuk bergabung ke tim kamu di <strong>TeamLab</strong>.
            </p>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin-bottom:24px;">
              <tr><td style="padding:4px 0;font-size:13px;color:#64748B;">Pelamar</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#0F172A;text-align:right;">${escapeHtml(applicantName)}</td></tr>
              <tr><td style="padding:4px 0;font-size:13px;color:#64748B;">Tim</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#0F172A;text-align:right;">${escapeHtml(team.name)}</td></tr>
              <tr><td style="padding:4px 0;font-size:13px;color:#64748B;">Kompetisi</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#0F172A;text-align:right;">${escapeHtml(team.competition_name)}</td></tr>
              <tr><td style="padding:4px 0;font-size:13px;color:#64748B;">Posisi Dilamar</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#0F766E;text-align:right;">${escapeHtml(roleName)}</td></tr>
              <tr><td style="padding:4px 0;font-size:13px;color:#64748B;">Waktu Pengajuan</td><td style="padding:4px 0;font-size:13px;font-weight:500;color:#334155;text-align:right;">${escapeHtml(submittedAt)} WIB</td></tr>
            </table>
            <a href="https://teamlab.my.id/Dashboard/Dashboard.html" style="display:inline-block;background:#0F766E;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;">
              Buka Dashboard &amp; Join Requests →
            </a>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    const text = `Permintaan Bergabung Baru - TeamLab\n\nPelamar: ${applicantName}\nTim: ${team.name}\nKompetisi: ${team.competition_name}\nPosisi: ${roleName}\nWaktu: ${submittedAt} WIB\n\nTinjau lamaran di: https://teamlab.my.id/Dashboard/Dashboard.html`;

    let resendRes: Response;
    try {
        resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${resendApiKey}`,
                'Idempotency-Key': `new_application:${applicationId}`,
            },
            signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(10000) : undefined,
            body: JSON.stringify({
                from: 'TeamLab <no-reply@auth.teamlab.my.id>',
                to: [leaderEmail],
                subject: `Lamaran Baru: ${applicantName} melamar ${roleName} di ${team.name}`,
                html,
                text,
            }),
        });
    } catch (fetchErr) {
        const errMsg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
        await admin
            .from('email_notification_logs')
            .update({ status: 'failed', error_message: `Resend request failed: ${errMsg}`.slice(0, 500) })
            .eq('id', logId);
        return jsonResponse({ ok: false, error: 'Resend request timeout or network error' }, 504);
    }

    const resendBody = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
        await admin
            .from('email_notification_logs')
            .update({ status: 'failed', error_message: JSON.stringify(resendBody).slice(0, 500) })
            .eq('id', logId);
        return jsonResponse({ ok: false, error: 'Resend API failed', detail: resendBody }, 502);
    }

    await admin
        .from('email_notification_logs')
        .update({
            status: 'sent',
            provider_message_id: resendBody?.id || null,
            error_message: null,
            sent_at: new Date().toISOString(),
        })
        .eq('id', logId);

    return jsonResponse({ ok: true, id: resendBody?.id || null }, 200);
});
