/**
 * dashboard.js
 * Mengelola Dashboard TeamLab: Summary Cards, Join Requests (Approve/Decline),
 * Notifications, My Teams, dan Teams I'm In berbasis data aktual Supabase.
 */

import { supabase } from './supabase.js';
import { initMobileBottomNav } from './mobileBottomNav.js';

const LOGIN_PAGE_URL = '../Auth/Login.html';

let currentUserId = null;
let pendingConfirmAction = null;

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatRelativeTime(isoStr) {
    if (!isoStr) return 'Baru saja';
    const date = new Date(isoStr);
    if (Number.isNaN(date.getTime())) return 'Baru saja';
    const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
    if (diffMins < 1) return 'Baru saja';
    if (diffMins < 60) return `${diffMins} menit lalu`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} jam lalu`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return `${diffDays} hari lalu`;
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateId(isoStr) {
    if (!isoStr) return '-';
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '-';
    return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function buildInitials(firstName, lastName) {
    const f = String(firstName || '').trim();
    const l = String(lastName || '').trim();
    if (f && l) return `${f[0]}${l[0]}`.toUpperCase();
    if (f) return f.slice(0, 2).toUpperCase();
    return '?';
}

function getTodayIsoLocal() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function computeTeamStatus(team, currentMembers, maxCapacity) {
    const todayIso = getTodayIsoLocal();
    const deadlinePassed = Boolean(team.application_deadline && todayIso > team.application_deadline);
    if (team.status !== 'open' || deadlinePassed) {
        return { label: 'Closed', cls: 'is-closed' };
    }
    if (currentMembers >= maxCapacity) {
        return { label: 'Full', cls: 'is-full' };
    }
    return { label: 'Recruiting', cls: 'is-recruiting' };
}

function initTabs() {
    const reqBtn = document.getElementById('tab-requests-btn');
    const notifBtn = document.getElementById('tab-notifications-btn');
    const reqPanel = document.getElementById('panel-requests');
    const notifPanel = document.getElementById('panel-notifications');
    const markAllBtn = document.getElementById('mark-all-read-btn');

    const switchTab = (tab) => {
        const isReq = tab === 'requests';
        reqBtn?.classList.toggle('is-active', isReq);
        notifBtn?.classList.toggle('is-active', !isReq);
        reqBtn?.setAttribute('aria-selected', String(isReq));
        notifBtn?.setAttribute('aria-selected', String(!isReq));
        if (reqPanel) reqPanel.hidden = !isReq;
        if (notifPanel) notifPanel.hidden = isReq;
        if (markAllBtn) {
            markAllBtn.hidden = isReq || markAllBtn.dataset.hasUnread !== 'true';
        }
    };

    reqBtn?.addEventListener('click', () => switchTab('requests'));
    notifBtn?.addEventListener('click', () => switchTab('notifications'));
}

function initConfirmModal() {
    const backdrop = document.getElementById('dash-confirm-backdrop');
    const cancelBtn = document.getElementById('dash-confirm-cancel');
    const submitBtn = document.getElementById('dash-confirm-submit');
    const errEl = document.getElementById('dash-confirm-error');
    if (!backdrop || !cancelBtn || !submitBtn) return;

    const closeModal = () => {
        backdrop.hidden = true;
        pendingConfirmAction = null;
        if (errEl) errEl.hidden = true;
    };

    cancelBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop && !submitBtn.disabled) closeModal();
    });

    submitBtn.addEventListener('click', async () => {
        if (!pendingConfirmAction) return;
        submitBtn.disabled = true;
        cancelBtn.disabled = true;
        if (errEl) errEl.hidden = true;

        try {
            await pendingConfirmAction();
            closeModal();
            await loadDashboardData();
        } catch (err) {
            if (errEl) {
                errEl.textContent = err?.message || 'Gagal memproses keputusan. Silakan coba lagi.';
                errEl.hidden = false;
            }
        } finally {
            submitBtn.disabled = false;
            cancelBtn.disabled = false;
        }
    });
}

function openConfirmModal({ title, desc, confirmLabel, isDanger, onConfirm }) {
    const backdrop = document.getElementById('dash-confirm-backdrop');
    const titleEl = document.getElementById('dash-confirm-title');
    const descEl = document.getElementById('dash-confirm-desc');
    const submitBtn = document.getElementById('dash-confirm-submit');
    const errEl = document.getElementById('dash-confirm-error');
    if (!backdrop || !titleEl || !descEl || !submitBtn) return;

    titleEl.textContent = title;
    descEl.textContent = desc;
    submitBtn.textContent = confirmLabel;
    submitBtn.className = isDanger ? 'btn btn-danger-outline' : 'btn btn-primary';
    if (errEl) errEl.hidden = true;

    pendingConfirmAction = onConfirm;
    backdrop.hidden = false;
}

function renderJoinRequests(requests) {
    const container = document.getElementById('join-requests-list');
    if (!container) return;

    if (requests.length === 0) {
        container.innerHTML = '<div class="empty-card">Belum ada permintaan bergabung yang menunggu keputusan.</div>';
        return;
    }

    container.innerHTML = '';
    requests.forEach((req) => {
        const applicant = req.profiles || {};
        const fullName = `${applicant.first_name || ''} ${applicant.last_name || ''}`.trim() || 'Mahasiswa';
        const skills = (applicant.profile_skills || [])
            .map((ps) => ps.skills?.name)
            .filter(Boolean)
            .slice(0, 5);

        const card = document.createElement('article');
        card.className = 'request-card';
        card.innerHTML = `
            <div class="request-main">
                <div class="avatar-circle">${escapeHtml(buildInitials(applicant.first_name, applicant.last_name))}</div>
                <div class="request-info">
                    <div class="request-top">
                        <strong>${escapeHtml(fullName)}</strong>
                        <span class="request-time">${escapeHtml(formatRelativeTime(req.created_at))}</span>
                    </div>
                    <p class="request-target">
                        Melamar posisi <strong>${escapeHtml(req.team_positions?.role_name || '-')}</strong> di tim <strong>${escapeHtml(req.teams?.name || '-')}</strong>
                    </p>
                    ${req.message ? `<p class="request-message">"${escapeHtml(req.message)}"</p>` : ''}
                    ${skills.length > 0 ? `<div class="skill-chips">${skills.map((s) => `<span class="skill-chip">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
                </div>
            </div>
            <div class="request-actions">
                <a href="../Talent/TalentProfile.html?id=${encodeURIComponent(req.applicant_id)}" class="btn btn-secondary">Lihat Profil</a>
                <button type="button" class="btn btn-danger-outline" data-action="decline">Decline</button>
                <button type="button" class="btn btn-primary" data-action="shortlist">Shortlist</button>
            </div>
        `;

        card.querySelector('[data-action="shortlist"]')?.addEventListener('click', () => {
            openConfirmModal({
                title: 'Masukkan ke Candidate Pool?',
                desc: `${fullName} akan lolos seleksi awal dan masuk Candidate Pool tim ${req.teams?.name || ''}. Penentuan role & finalisasi dilakukan di Team Management.`,
                confirmLabel: 'Ya, Shortlist',
                isDanger: false,
                onConfirm: async () => {
                    const { error } = await supabase.rpc('screen_application', {
                        p_application_id: req.id,
                        p_decision: 'shortlist',
                    });
                    if (error) throw error;
                },
            });
        });

        card.querySelector('[data-action="decline"]')?.addEventListener('click', () => {
            openConfirmModal({
                title: 'Tolak Permintaan Bergabung?',
                desc: `Lamaran ${fullName} untuk posisi ${req.team_positions?.role_name || ''} akan ditolak.`,
                confirmLabel: 'Ya, Decline',
                isDanger: true,
                onConfirm: async () => {
                    const { error } = await supabase.rpc('screen_application', {
                        p_application_id: req.id,
                        p_decision: 'reject',
                    });
                    if (error) throw error;
                },
            });
        });

        container.appendChild(card);
    });
}

function renderNotifications(notifications) {
    const container = document.getElementById('notifications-list');
    const markAllBtn = document.getElementById('mark-all-read-btn');
    if (!container) return;

    const unreadCount = notifications.filter((n) => !n.is_read).length;
    if (markAllBtn) {
        markAllBtn.dataset.hasUnread = String(unreadCount > 0);
        const notifTabActive = document.getElementById('tab-notifications-btn')?.classList.contains('is-active');
        markAllBtn.hidden = !notifTabActive || unreadCount === 0;
    }

    if (notifications.length === 0) {
        container.innerHTML = '<div class="empty-card">Belum ada notifikasi aktivitas.</div>';
        return;
    }

    container.innerHTML = '';
    notifications.forEach((n) => {
        const card = document.createElement('article');
        card.className = `notif-card${n.is_read ? '' : ' is-unread'}`;
        card.innerHTML = `
            <div class="notif-main">
                <span class="notif-dot" aria-hidden="true"></span>
                <div class="notif-body">
                    <strong>${escapeHtml(n.title)}</strong>
                    <p>${escapeHtml(n.message)}</p>
                    <span class="notif-time">${escapeHtml(formatRelativeTime(n.created_at))}</span>
                </div>
            </div>
            <div class="notif-actions">
                ${n.action_url ? `<a href="${escapeHtml(n.action_url)}" class="btn btn-secondary">Buka</a>` : ''}
                ${!n.is_read ? '<button type="button" class="btn-text" data-mark-read>Tandai Dibaca</button>' : ''}
            </div>
        `;

        card.querySelector('[data-mark-read]')?.addEventListener('click', async (e) => {
            e.currentTarget.disabled = true;
            await supabase
                .from('notifications')
                .update({ is_read: true, read_at: new Date().toISOString() })
                .eq('id', n.id);
            await loadDashboardData();
        });

        container.appendChild(card);
    });
}

function renderMyTeams(teams, capMap) {
    const container = document.getElementById('my-teams-list');
    const pill = document.getElementById('my-teams-count-pill');
    if (pill) pill.textContent = `${teams.length} Tim`;
    if (!container) return;

    if (teams.length === 0) {
        container.innerHTML = '<div class="empty-card">Kamu belum membuat tim. Klik <strong>+ Create Team</strong> untuk memulai rekrutmen.</div>';
        return;
    }

    container.innerHTML = '';
    teams.forEach((team) => {
        const positions = team.team_positions || [];
        const totalReq = positions.reduce((acc, p) => acc + (Number(p.required_members) || 0), 0);
        const totalFilled = positions.reduce((acc, p) => acc + (capMap.get(Number(p.id))?.filled || 0), 0);
        const currentMembers = 1 + totalFilled;
        const maxCapacity = 1 + totalReq;
        const status = computeTeamStatus(team, currentMembers, maxCapacity);

        const card = document.createElement('article');
        card.className = 'team-item-card';
        card.innerHTML = `
            <div class="team-item-head">
                <div class="team-badges">
                    <span class="role-badge is-leader">Ketua Tim</span>
                    <span class="status-badge ${status.cls}">${status.label}</span>
                </div>
                <span class="count-pill">${escapeHtml(team.competition_category)}</span>
            </div>
            <div>
                <h3 class="team-item-title">${escapeHtml(team.name)}</h3>
                <p class="team-item-sub">${escapeHtml(team.competition_name)}</p>
            </div>
            <div class="team-item-meta">
                <span><strong>${currentMembers}/${maxCapacity}</strong> Anggota</span>
                <span>Lamaran: <strong>${escapeHtml(formatDateId(team.application_deadline))}</strong></span>
                <span>Kompetisi: <strong>${escapeHtml(formatDateId(team.competition_deadline || team.deadline))}</strong></span>
            </div>
            <div class="team-item-actions">
                <a href="../Explore%20Teams/TeamDetail.html?id=${encodeURIComponent(team.id)}" class="btn btn-primary">Lihat Detail</a>
                <a href="../Team%20Management/TeamManagement.html?id=${encodeURIComponent(team.id)}" class="btn btn-secondary">Manage Team</a>
            </div>
        `;
        container.appendChild(card);
    });
}

function renderTeamsImIn(memberships, capMap) {
    const container = document.getElementById('teams-in-list');
    const pill = document.getElementById('teams-in-count-pill');
    if (pill) pill.textContent = `${memberships.length} Tim`;
    if (!container) return;

    if (memberships.length === 0) {
        container.innerHTML = '<div class="empty-card">Kamu belum bergabung sebagai anggota di tim lain. Jelajahi tim di halaman Explore!</div>';
        return;
    }

    container.innerHTML = '';
    memberships.forEach((m) => {
        const team = m.teams;
        if (!team) return;
        const positions = team.team_positions || [];
        const totalReq = positions.reduce((acc, p) => acc + (Number(p.required_members) || 0), 0);
        const totalFilled = positions.reduce((acc, p) => acc + (capMap.get(Number(p.id))?.filled || 0), 0);
        const currentMembers = 1 + totalFilled;
        const maxCapacity = 1 + totalReq;
        const status = computeTeamStatus(team, currentMembers, maxCapacity);
        const leaderName = `${team.profiles?.first_name || ''} ${team.profiles?.last_name || ''}`.trim() || 'Ketua Tim';

        const card = document.createElement('article');
        card.className = 'team-item-card';
        card.innerHTML = `
            <div class="team-item-head">
                <div class="team-badges">
                    <span class="role-badge is-member">Anggota</span>
                    <span class="status-badge ${status.cls}">${status.label}</span>
                </div>
                <span class="count-pill">${escapeHtml(m.team_positions?.role_name || 'Anggota')}</span>
            </div>
            <div>
                <h3 class="team-item-title">${escapeHtml(team.name)}</h3>
                <p class="team-item-sub">${escapeHtml(team.competition_name)}</p>
            </div>
            <div class="team-item-meta">
                <span>Ketua: <strong>${escapeHtml(leaderName)}</strong></span>
                <span><strong>${currentMembers}/${maxCapacity}</strong> Anggota</span>
            </div>
            <div class="team-item-actions">
                <a href="${team.recruitment_finalized_at ? `../Team%20Management/TeamManagement.html?id=${encodeURIComponent(team.id)}` : `../Explore%20Teams/TeamDetail.html?id=${encodeURIComponent(team.id)}`}" class="btn btn-primary">Lihat Detail Tim</a>
                <a href="../Talent/TalentProfile.html?id=${encodeURIComponent(team.created_by)}" class="btn btn-secondary">Profil Ketua</a>
            </div>
        `;
        container.appendChild(card);
    });
}

async function loadDashboardData() {
    if (!currentUserId) return;

    const [myTeamsRes, membershipsRes, notifsRes] = await Promise.all([
        supabase
            .from('teams')
            .select(`
                id, name, competition_name, competition_category, status,
                deadline, competition_deadline, application_deadline, created_at,
                team_positions ( id, role_name, required_members )
            `)
            .eq('created_by', currentUserId)
            .order('created_at', { ascending: false }),
        supabase
            .from('team_members')
            .select(`
                id, team_id, position_id, member_status,
                team_positions ( id, role_name ),
                teams (
                    id, created_by, name, competition_name, competition_category, status,
                    deadline, competition_deadline, application_deadline, recruitment_finalized_at,
                    profiles:created_by ( id, first_name, last_name ),
                    team_positions ( id, required_members )
                )
            `)
            .eq('profile_id', currentUserId)
            .eq('is_leader', false)
            .eq('member_status', 'active'),
        supabase
            .from('notifications')
            .select('id, type, title, message, related_team_id, action_url, is_read, created_at')
            .eq('user_id', currentUserId)
            .order('created_at', { ascending: false })
            .limit(30),
    ]);

    if (myTeamsRes.error) throw myTeamsRes.error;
    if (membershipsRes.error) throw membershipsRes.error;
    if (notifsRes.error) throw notifsRes.error;

    const myTeams = myTeamsRes.data || [];
    const memberships = (membershipsRes.data || []).filter((m) => m.teams && m.teams.created_by !== currentUserId);
    const notifications = notifsRes.data || [];

    const myTeamIds = myTeams.map((t) => t.id);
    const allTeamIds = [...new Set([...myTeamIds, ...memberships.map((m) => m.team_id)])];

    let pendingRequests = [];
    if (myTeamIds.length > 0) {
        const reqRes = await supabase
            .from('applications')
            .select(`
                id, team_id, position_id, applicant_id, message, status, created_at,
                teams ( id, name ),
                team_positions ( id, role_name ),
                profiles:applicant_id (
                    id, first_name, last_name,
                    profile_skills ( skills ( id, name ) )
                )
            `)
            .in('team_id', myTeamIds)
            .eq('status', 'pending')
            .order('created_at', { ascending: false });

        if (reqRes.error) throw reqRes.error;
        pendingRequests = reqRes.data || [];
    }

    const capMap = new Map();
    if (allTeamIds.length > 0) {
        const { data: capData, error: capErr } = await supabase.rpc('get_team_position_capacities', {
            p_team_ids: allTeamIds,
        });
        if (!capErr && Array.isArray(capData)) {
            capData.forEach((row) => {
                capMap.set(Number(row.position_id), {
                    required: Number(row.required_members),
                    filled: Number(row.filled_slots),
                    remaining: Number(row.remaining_slots),
                });
            });
        }
    }

    const unreadCount = notifications.filter((n) => !n.is_read).length;

    document.getElementById('stat-my-teams').textContent = String(myTeams.length);
    document.getElementById('stat-pending-requests').textContent = String(pendingRequests.length);
    document.getElementById('stat-teams-in').textContent = String(memberships.length);
    document.getElementById('stat-unread-notifs').textContent = String(unreadCount);

    const reqBadge = document.getElementById('tab-requests-badge');
    if (reqBadge) {
        reqBadge.textContent = String(pendingRequests.length);
        reqBadge.hidden = pendingRequests.length === 0;
    }

    const notifBadge = document.getElementById('tab-notifs-badge');
    if (notifBadge) {
        notifBadge.textContent = String(unreadCount);
        notifBadge.hidden = unreadCount === 0;
    }

    renderJoinRequests(pendingRequests);
    renderNotifications(notifications);
    renderMyTeams(myTeams, capMap);
    renderTeamsImIn(memberships, capMap);
}

async function initDashboard() {
    initMobileBottomNav();
    initTabs();
    initConfirmModal();

    const guard = document.getElementById('auth-guard-status');
    const guardText = document.getElementById('auth-guard-text');
    const errBox = document.getElementById('dashboard-error');
    const app = document.getElementById('dashboard-app');

    document.getElementById('mark-all-read-btn')?.addEventListener('click', async () => {
        if (!currentUserId) return;
        await supabase
            .from('notifications')
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq('user_id', currentUserId)
            .eq('is_read', false);
        await loadDashboardData();
    });

    try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data?.session?.user) {
            if (guardText) guardText.textContent = 'Sesi login tidak ditemukan. Mengalihkan ke halaman Login...';
            window.location.replace(LOGIN_PAGE_URL);
            return;
        }

        currentUserId = data.session.user.id;
        await loadDashboardData();
        if (guard) guard.hidden = true;
        if (app) app.hidden = false;
    } catch (err) {
        if (guard) guard.hidden = true;
        if (errBox) {
            errBox.textContent = 'Gagal memuat data dashboard. Silakan muat ulang halaman.';
            errBox.hidden = false;
        }
        console.error('[TeamLab Dashboard] Error:', err);
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDashboard);
    } else {
        initDashboard();
    }
}
