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

function buildEmailContent(
    eventType: 'recruitment_approved' | 'recruitment_rejected',
    recipientName: string,
    teamName: string,
    compName: string,
) {
    const isApproved = eventType === 'recruitment_approved';
    const subject = isApproved
        ? `Selamat! Anda Resmi Bergabung di Tim ${teamName}`
        : `Hasil Seleksi Rekrutmen Tim ${teamName}`;
    const heading = isApproved ? 'Selamat! Anda Resmi Bergabung' : 'Hasil Seleksi Rekrutmen Tim';
    const bodyText = isApproved
        ? `Halo ${recipientName}, rekrutmen tim <strong>${escapeHtml(teamName)}</strong> (${escapeHtml(compName)}) telah difinalisasi dan Anda resmi terpilih sebagai anggota tim.`
        : `Halo ${recipientName}, rekrutmen tim <strong>${escapeHtml(teamName)}</strong> (${escapeHtml(compName)}) telah difinalisasi. Mohon maaf, Anda belum terpilih pada komposisi final tim ini.`;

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
            <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0F172A;">${heading}</h1>
            <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">${bodyText}</p>
            <a href="https://teamlab.my.id/Dashboard/Dashboard.html" style="display:inline-block;background:#0F766E;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;">
              Buka Dashboard TeamLab →
            </a>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    const text = `${heading}\n\n${isApproved ? `Selamat ${recipientName}, Anda resmi terpilih di tim ${teamName} (${compName}).` : `Halo ${recipientName}, mohon maaf Anda belum terpilih pada komposisi final tim ${teamName} (${compName}).`}\n\nDashboard: https://teamlab.my.id/Dashboard/Dashboard.html`;

    return { subject, html, text };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: CORS_HEADERS });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const resendApiKey = Deno.env.get('RESEND_API_KEY');

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
        return jsonResponse({ ok: false, error: 'Server configuration incomplete' }, 500);
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
        return jsonResponse({ ok: false, error: 'Missing Authorization header' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
        return jsonResponse({ ok: false, error: 'Invalid or expired JWT' }, 401);
    }
    const callerId = userData.user.id;

    let teamId = 0;
    try {
        const body = await req.json();
        teamId = Number(body?.team_id);
    } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
    }
    if (!Number.isInteger(teamId) || teamId <= 0) {
        return jsonResponse({ ok: false, error: 'Invalid team_id' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    // Verifikasi tim ada, milik caller, dan benar-benar sudah difinalisasi
    const { data: team, error: teamErr } = await admin
        .from('teams')
        .select('id, created_by, name, competition_name, recruitment_finalized_at')
        .eq('id', teamId)
        .maybeSingle();

    if (teamErr) {
        console.error('[notify-recruitment-finalized] Failed to load team:', teamErr.message);
        return jsonResponse({ ok: false, error: 'Failed to load team data' }, 500);
    }
    if (!team) {
        return jsonResponse({ ok: false, error: 'Team not found' }, 404);
    }
    if (team.created_by !== callerId) {
        return jsonResponse({ ok: false, error: 'Forbidden: caller is not the team leader' }, 403);
    }
    if (!team.recruitment_finalized_at) {
        return jsonResponse({ ok: false, error: 'Team recruitment is not finalized yet' }, 400);
    }

    if (!resendApiKey) {
        return jsonResponse({ ok: false, error: 'RESEND_API_KEY not configured' }, 500);
    }

    // Tentukan daftar penerima sepenuhnya dari database (server-side)
    // - Approved: team_members active dengan finalized_at = recruitment_finalized_at
    // - Rejected: kandidat dari Candidate Pool (baik lamaran maupun invitation) yang tidak terpilih
    //   saat finalisasi -> team_members removed dengan finalized_at IS NULL, dikurangi yang withdrawn.
    //   (Kandidat Stage 1 Reject tidak pernah masuk team_members; anggota resmi yang dikeluarkan
    //   sebelumnya memiliki finalized_at IS NOT NULL).
    const [approvedRes, removedPoolRes, withdrawnAppsRes] = await Promise.all([
        admin
            .from('team_members')
            .select('profile_id')
            .eq('team_id', teamId)
            .eq('is_leader', false)
            .eq('member_status', 'active')
            .eq('finalized_at', team.recruitment_finalized_at),
        admin
            .from('team_members')
            .select('profile_id')
            .eq('team_id', teamId)
            .eq('is_leader', false)
            .eq('member_status', 'removed')
            .is('finalized_at', null),
        admin
            .from('applications')
            .select('applicant_id')
            .eq('team_id', teamId)
            .eq('status', 'withdrawn'),
    ]);

    if (approvedRes.error || removedPoolRes.error || withdrawnAppsRes.error) {
        console.error(
            '[notify-recruitment-finalized] Failed to load recipients:',
            approvedRes.error?.message || removedPoolRes.error?.message || withdrawnAppsRes.error?.message,
        );
        return jsonResponse({ ok: false, error: 'Failed to load recruitment recipients' }, 500);
    }

    const approvedSet = new Set<string>();
    for (const row of approvedRes.data || []) {
        const uid = String(row.profile_id || '');
        if (uid && uid !== callerId) approvedSet.add(uid);
    }

    const withdrawnSet = new Set<string>();
    for (const row of withdrawnAppsRes.data || []) {
        const uid = String(row.applicant_id || '');
        if (uid) withdrawnSet.add(uid);
    }

    const rejectedSet = new Set<string>();
    for (const row of removedPoolRes.data || []) {
        const uid = String(row.profile_id || '');
        if (uid && uid !== callerId && !approvedSet.has(uid) && !withdrawnSet.has(uid)) {
            rejectedSet.add(uid);
        }
    }

    const jobs: Array<{ userId: string; eventType: 'recruitment_approved' | 'recruitment_rejected' }> = [
        ...Array.from(approvedSet).map((userId) => ({ userId, eventType: 'recruitment_approved' as const })),
        ...Array.from(rejectedSet).map((userId) => ({ userId, eventType: 'recruitment_rejected' as const })),
    ];

    let sentCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const job of jobs) {
        const { data: claimRows, error: claimErr } = await admin.rpc('claim_recruitment_email_job', {
            p_team_id: teamId,
            p_recipient_user_id: job.userId,
            p_event_type: job.eventType,
            p_stale_seconds: 120,
        });

        if (claimErr || !Array.isArray(claimRows) || claimRows.length === 0) {
            failedCount++;
            continue;
        }
        const claim = claimRows[0];
        if (!claim.claimed) {
            skippedCount++;
            continue;
        }
        const logId = claim.log_id;

        const { data: authUser, error: authErr } = await admin.auth.admin.getUserById(job.userId);
        const recipientEmail = authUser?.user?.email;
        if (authErr || !recipientEmail) {
            await admin
                .from('recruitment_email_logs')
                .update({ status: 'failed', error_message: 'Recipient email not found' })
                .eq('id', logId);
            failedCount++;
            continue;
        }

        const { data: prof } = await admin
            .from('profiles')
            .select('first_name, last_name')
            .eq('id', job.userId)
            .maybeSingle();
        const recipientName = `${prof?.first_name || ''} ${prof?.last_name || ''}`.trim() || 'Mahasiswa TeamLab';

        const { subject, html, text } = buildEmailContent(job.eventType, recipientName, team.name, team.competition_name);

        try {
            const resendRes = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${resendApiKey}`,
                    'Idempotency-Key': `recruitment_finalized:${teamId}:${job.userId}:${job.eventType}`,
                },
                signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(10000) : undefined,
                body: JSON.stringify({
                    from: 'TeamLab <no-reply@auth.teamlab.my.id>',
                    to: [recipientEmail],
                    subject,
                    html,
                    text,
                }),
            });

            const resendBody = await resendRes.json().catch(() => ({}));
            if (!resendRes.ok) {
                await admin
                    .from('recruitment_email_logs')
                    .update({ status: 'failed', error_message: JSON.stringify(resendBody).slice(0, 500) })
                    .eq('id', logId);
                failedCount++;
                continue;
            }

            await admin
                .from('recruitment_email_logs')
                .update({
                    status: 'sent',
                    provider_message_id: resendBody?.id || null,
                    error_message: null,
                    sent_at: new Date().toISOString(),
                })
                .eq('id', logId);
            sentCount++;
        } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            await admin
                .from('recruitment_email_logs')
                .update({ status: 'failed', error_message: `Resend request failed: ${errMsg}`.slice(0, 500) })
                .eq('id', logId);
            failedCount++;
        }
    }

    return jsonResponse({
        ok: true,
        team_id: teamId,
        sent: sentCount,
        skipped: skippedCount,
        failed: failedCount,
    }, 200);
});
