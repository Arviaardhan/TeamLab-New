/**
 * talentProfile.js
 * Halaman Talent Profile mahasiswa TeamLab:
 * - Memuat profil lengkap dari public.profiles, profile_skills, dan team_members (active).
 * - Avatar fallback reusable dari talent.js.
 * - Tombol Edit Profile (khusus pemilik) dan Invite to Team (via RPC invite_candidate).
 */

import { supabase } from './supabase.js';
import { initMobileBottomNav } from './mobileBottomNav.js';
import { renderTalentAvatar } from './talent.js';

let currentUserId = null;
let currentUserUniversity = '';
let targetProfile = null;
let leaderOpenTeams = [];
let toastTimer = null;

const ACHIEVEMENT_LABELS = {
    juara_1: 'Juara 1',
    juara_2: 'Runner-up / Juara 2',
    juara_3: 'Juara 3',
    top_3: 'Top 3',
    top_5: 'Top 5',
    top_10: 'Top 10',
    finalist: 'Finalist',
    participant: 'Participant',
    other: 'Other',
};

function formatAchievementLabel(row) {
    if (row.achievement_type === 'other' && row.custom_achievement_label) {
        return row.custom_achievement_label;
    }
    return ACHIEVEMENT_LABELS[row.achievement_type] || row.achievement_type;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function showToast(isSuccess, msg) {
    const el = document.getElementById('tp-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `tp-toast ${isSuccess ? 'is-success' : 'is-error'}`;
    el.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        el.hidden = true;
    }, 4500);
}

function syncInvitePositions() {
    const teamSelect = document.getElementById('invite-team-select');
    const posSelect = document.getElementById('invite-position-select');
    if (!teamSelect || !posSelect) return;

    const selectedTeam = leaderOpenTeams.find((tm) => Number(tm.id) === Number(teamSelect.value));
    const positions = selectedTeam?.team_positions || [];
    posSelect.innerHTML = '<option value="">-- Pilih Posisi (Opsional) --</option>'
        + positions.map((p) => `<option value="${p.id}">${escapeHtml(p.role_name)}</option>`).join('');
}

function initInviteModal() {
    const triggerBtn = document.getElementById('btn-invite-to-team');
    const backdrop = document.getElementById('invite-modal-backdrop');
    const closeX = document.getElementById('invite-close-x');
    const cancelBtn = document.getElementById('invite-cancel-btn');
    const teamSelect = document.getElementById('invite-team-select');
    const form = document.getElementById('invite-form');
    const submitBtn = document.getElementById('invite-submit-btn');
    const noTeamsEl = document.getElementById('invite-no-teams');
    const feedbackEl = document.getElementById('invite-feedback');
    const msgEl = document.getElementById('invite-message');

    const closeModal = () => {
        if (backdrop) backdrop.hidden = true;
    };

    triggerBtn?.addEventListener('click', () => {
        if (!currentUserId) {
            window.location.href = '../Auth/Login.html';
            return;
        }
        if (feedbackEl) feedbackEl.hidden = true;
        if (msgEl) msgEl.value = '';

        if (leaderOpenTeams.length === 0) {
            if (noTeamsEl) noTeamsEl.hidden = false;
            if (form) form.hidden = true;
        } else {
            if (noTeamsEl) noTeamsEl.hidden = true;
            if (form) form.hidden = false;

            const leaderUni = currentUserUniversity.trim().toLowerCase();
            const talentUni = (targetProfile?.university || '').trim().toLowerCase();
            const sameUni = Boolean(leaderUni && talentUni && leaderUni === talentUni);

            if (teamSelect) {
                teamSelect.innerHTML = leaderOpenTeams.map((tm) => {
                    const blocked = Boolean(tm.same_institution_only && !sameUni);
                    const label = `${escapeHtml(tm.name)} — ${escapeHtml(tm.competition_name)}${blocked ? ' (Khusus 1 Instansi — Beda Kampus)' : ''}`;
                    return `<option value="${tm.id}"${blocked ? ' disabled' : ''}>${label}</option>`;
                }).join('');

                const firstEligible = leaderOpenTeams.find((tm) => !(tm.same_institution_only && !sameUni));
                if (firstEligible) {
                    teamSelect.value = String(firstEligible.id);
                    if (submitBtn) submitBtn.disabled = false;
                } else {
                    teamSelect.value = '';
                    if (submitBtn) submitBtn.disabled = true;
                    if (feedbackEl) {
                        feedbackEl.textContent = 'Semua tim terbuka Anda dibatasi khusus 1 instansi dan kandidat ini berasal dari instansi berbeda.';
                        feedbackEl.className = 'form-feedback is-error';
                        feedbackEl.hidden = false;
                    }
                }
                syncInvitePositions();
            }
        }
        if (backdrop) backdrop.hidden = false;
    });

    closeX?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);
    backdrop?.addEventListener('click', (e) => {
        if (e.target === backdrop && !submitBtn?.disabled) closeModal();
    });
    teamSelect?.addEventListener('change', syncInvitePositions);

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!targetProfile || !submitBtn || submitBtn.disabled) return;

        const pTeamId = Number(teamSelect?.value);
        const posVal = document.getElementById('invite-position-select')?.value;
        const pSuggestedPositionId = posVal ? Number(posVal) : null;
        const pMessage = (msgEl?.value || '').trim() || null;
        if (!pTeamId) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Mengirim...';
        if (feedbackEl) feedbackEl.hidden = true;

        try {
            const { error } = await supabase.rpc('invite_candidate', {
                p_team_id: pTeamId,
                p_invitee_id: targetProfile.id,
                p_suggested_position_id: pSuggestedPositionId,
                p_message: pMessage,
            });
            if (error) throw error;

            closeModal();
            showToast(true, `Undangan berhasil dikirim ke ${targetProfile.fullName}!`);
        } catch (err) {
            if (feedbackEl) {
                feedbackEl.textContent = err?.message || 'Gagal mengirim undangan.';
                feedbackEl.className = 'form-feedback is-error';
                feedbackEl.hidden = false;
            }
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Kirim Undangan';
        }
    });
}

async function initTalentProfile() {
    initMobileBottomNav();
    initInviteModal();

    const loadingEl = document.getElementById('tp-loading');
    const errorEl = document.getElementById('tp-error');
    const appEl = document.getElementById('tp-app');

    const params = new URLSearchParams(window.location.search);
    const profileIdParam = (params.get('id') || '').trim();

    try {
        const { data: sessionData } = await supabase.auth.getSession();
        currentUserId = sessionData?.session?.user?.id || null;

        const resolvedId = profileIdParam || currentUserId;
        if (!resolvedId) {
            throw new Error('ID profil mahasiswa tidak ditemukan.');
        }

        const queries = [
            supabase
                .from('profiles')
                .select('id, first_name, last_name, university, study_program, primary_skill, primary_role, bio, github_url, linkedin_url, portfolio_url, profile_skills ( skills ( id, name ) )')
                .eq('id', resolvedId)
                .maybeSingle(),
            supabase
                .from('team_members')
                .select('id, team_id, is_leader, member_status, team_positions ( role_name ), teams ( id, name, competition_name, status )')
                .eq('profile_id', resolvedId)
                .eq('member_status', 'active'),
            supabase.rpc('get_profile_achievements', { p_profile_id: resolvedId }),
        ];

        if (currentUserId && currentUserId !== resolvedId) {
            queries.push(
                supabase
                    .from('teams')
                    .select('id, name, competition_name, status, recruitment_finalized_at, same_institution_only, team_positions ( id, role_name )')
                    .eq('created_by', currentUserId)
                    .eq('status', 'open')
                    .is('recruitment_finalized_at', null)
                    .order('created_at', { ascending: false }),
                supabase
                    .from('profiles')
                    .select('university')
                    .eq('id', currentUserId)
                    .maybeSingle(),
            );
        }

        const results = await Promise.all(queries);
        const profRes = results[0];
        const membersRes = results[1];
        const achRes = results[2];
        const leaderTeamsRes = results[3];
        const viewerProfRes = results[4];

        if (profRes.error) throw profRes.error;
        if (!profRes.data) throw new Error('Profil mahasiswa tidak ditemukan.');

        const p = profRes.data;
        const fullName = `${p.first_name || ''} ${p.last_name || ''}`.trim() || 'Mahasiswa';
        const skills = (p.profile_skills || []).map((ps) => ps.skills?.name).filter(Boolean);
        const officialMemberships = (membersRes.data || []).filter((m) => Boolean(m.teams));

        targetProfile = { ...p, fullName, skills };
        leaderOpenTeams = leaderTeamsRes?.data || [];
        currentUserUniversity = viewerProfRes?.data?.university || '';

        document.title = `${fullName} - Talent Profile - TeamLab`;

        // Header
        const avatarSlot = document.getElementById('tp-avatar-slot');
        if (avatarSlot) avatarSlot.innerHTML = renderTalentAvatar(targetProfile);
        document.getElementById('tp-name').textContent = fullName;
        document.getElementById('tp-university').textContent = p.university || 'Universitas belum diisi';
        document.getElementById('tp-major').textContent = p.study_program || 'Jurusan belum diisi';

        // Action buttons visibility
        const isOwner = Boolean(currentUserId && currentUserId === p.id);
        const editBtn = document.getElementById('btn-edit-profile');
        const inviteBtn = document.getElementById('btn-invite-to-team');
        if (editBtn) editBtn.hidden = !isOwner;
        if (inviteBtn) inviteBtn.hidden = isOwner;

        // Stats (real data only: Teams & Wins [juara_1 only])
        const achievements = achRes?.error ? [] : (achRes?.data || []);
        const winsCount = achievements.filter((a) => a.achievement_type === 'juara_1').length;
        document.getElementById('tp-stat-teams').textContent = String(officialMemberships.length);
        document.getElementById('tp-stat-wins').textContent = String(winsCount);

        // About
        document.getElementById('tp-bio').textContent = p.bio?.trim()
            || 'Mahasiswa ini belum menambahkan bio atau deskripsi singkat.';
        document.getElementById('tp-primary-role').textContent = p.primary_role?.trim() || 'Belum diisi';
        document.getElementById('tp-primary-skill').textContent = p.primary_skill?.trim() || 'Belum diisi';

        const extLinks = [];
        if (p.github_url) extLinks.push(`<a href="${escapeHtml(p.github_url)}" target="_blank" rel="noopener noreferrer" class="tp-ext-link">GitHub ↗</a>`);
        if (p.linkedin_url) extLinks.push(`<a href="${escapeHtml(p.linkedin_url)}" target="_blank" rel="noopener noreferrer" class="tp-ext-link">LinkedIn ↗</a>`);
        if (p.portfolio_url) extLinks.push(`<a href="${escapeHtml(p.portfolio_url)}" target="_blank" rel="noopener noreferrer" class="tp-ext-link">Portfolio ↗</a>`);
        const linksEl = document.getElementById('tp-links');
        if (linksEl && extLinks.length > 0) {
            linksEl.innerHTML = extLinks.join('');
            linksEl.hidden = false;
        }

        // Projects & Portfolio (no dummy data — show real portfolio/github links if available, else empty state)
        const projectsEl = document.getElementById('tp-projects-list');
        if (projectsEl) {
            const items = [];
            if (p.portfolio_url) {
                items.push(`
                    <a href="${escapeHtml(p.portfolio_url)}" target="_blank" rel="noopener noreferrer" class="tp-item-card">
                        <div>
                            <div class="tp-item-title">Portfolio Website</div>
                            <div class="tp-item-sub">${escapeHtml(p.portfolio_url)}</div>
                        </div>
                        <span class="tp-status-pill is-active">Buka ↗</span>
                    </a>
                `);
            }
            if (p.github_url) {
                items.push(`
                    <a href="${escapeHtml(p.github_url)}" target="_blank" rel="noopener noreferrer" class="tp-item-card">
                        <div>
                            <div class="tp-item-title">GitHub Repositories</div>
                            <div class="tp-item-sub">${escapeHtml(p.github_url)}</div>
                        </div>
                        <span class="tp-status-pill is-closed">Buka ↗</span>
                    </a>
                `);
            }
            projectsEl.innerHTML = items.length > 0
                ? items.join('')
                : '<div class="tp-empty">Belum ada proyek atau tautan portofolio yang ditambahkan.</div>';
        }

        // Skills & Expertise
        const skillsEl = document.getElementById('tp-skills-list');
        if (skillsEl) {
            skillsEl.innerHTML = skills.length > 0
                ? skills.map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`).join('')
                : '<div class="tp-empty" style="width:100%;">Mahasiswa ini belum menambahkan skill.</div>';
        }

        // Teams Joined (official active members only)
        const teamsEl = document.getElementById('tp-teams-list');
        if (teamsEl) {
            if (officialMemberships.length === 0) {
                teamsEl.innerHTML = '<div class="tp-empty">Belum ada riwayat tim resmi yang dapat ditampilkan.</div>';
            } else {
                teamsEl.innerHTML = officialMemberships.map((m) => {
                    const tm = m.teams;
                    const roleText = m.is_leader ? 'Team Leader' : (m.team_positions?.role_name || 'Member');
                    const statusCls = tm.status === 'completed' ? 'is-completed' : (tm.status === 'open' ? 'is-active' : 'is-closed');
                    const statusLabel = tm.status === 'completed' ? 'Completed' : (tm.status === 'open' ? 'Active' : 'Closed');
                    return `
                        <a href="../Explore%20Teams/TeamDetail.html?id=${encodeURIComponent(tm.id)}" class="tp-item-card">
                            <div>
                                <div class="tp-item-title">${escapeHtml(tm.name)}</div>
                                <div class="tp-item-sub">${escapeHtml(tm.competition_name)} • ${escapeHtml(roleText)}</div>
                            </div>
                            <span class="tp-status-pill ${statusCls}">${statusLabel}</span>
                        </a>
                    `;
                }).join('');
            }
        }

        // Competition Achievements
        const achEl = document.getElementById('tp-achievements-list');
        if (achEl) {
            if (achievements.length === 0) {
                achEl.innerHTML = '<div class="tp-empty">Belum ada pencapaian kompetisi yang tercatat.</div>';
            } else {
                achEl.innerHTML = achievements.map((a) => {
                    const label = formatAchievementLabel(a);
                    const isWin = a.achievement_type === 'juara_1';
                    const dateText = a.competition_date ? ` • ${a.competition_date}` : '';
                    const proofHtml = a.proof_url
                        ? ` • <a href="${escapeHtml(a.proof_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--color-primary);font-weight:600;">Bukti ↗</a>`
                        : '';
                    return `
                        <div class="tp-item-card">
                            <div>
                                <div class="tp-item-title">${escapeHtml(a.competition_name)}</div>
                                <div class="tp-item-sub">${escapeHtml(a.team_name)} • ${escapeHtml(a.role_name)}${escapeHtml(dateText)}${proofHtml}</div>
                            </div>
                            <span class="tp-status-pill ${isWin ? 'is-win' : 'is-completed'}">${escapeHtml(label)}</span>
                        </div>
                    `;
                }).join('');
            }
        }

        if (loadingEl) loadingEl.hidden = true;
        if (appEl) appEl.hidden = false;
    } catch (err) {
        if (loadingEl) loadingEl.hidden = true;
        if (errorEl) {
            errorEl.textContent = err?.message || 'Gagal memuat profil mahasiswa.';
            errorEl.hidden = false;
        }
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initTalentProfile);
    } else {
        initTalentProfile();
    }
}
