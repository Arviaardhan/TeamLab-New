/**
 * teamManagement.js
 * Mengelola halaman Team Management khusus Ketua Tim.
 */

import { supabase } from './supabase.js';
import { COMPETITION_CATEGORIES } from './createTeam.js';
import { initMobileBottomNav } from './mobileBottomNav.js';

const LOGIN_PAGE_URL = '../Auth/Login.html';

let teamId = null;
let currentUserId = null;
let teamData = null;
let activeSkills = [];
let positionsData = [];
let membersData = [];
let capMap = new Map();
let goalsState = [];
let selectedPosSkills = new Set();
let pendingConfirmFn = null;

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function showFeedback(elId, isSuccess, msg) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.textContent = msg;
    el.className = `form-feedback ${isSuccess ? 'is-success' : 'is-error'}`;
    el.hidden = false;
}

function initTabs() {
    const tabs = document.querySelectorAll('.tm-tab');
    const panels = document.querySelectorAll('.tm-panel');
    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const target = tab.getAttribute('data-tab');
            tabs.forEach((t) => {
                const active = t === tab;
                t.classList.toggle('is-active', active);
                t.setAttribute('aria-selected', String(active));
            });
            panels.forEach((p) => {
                p.hidden = p.id !== `panel-${target}`;
            });
        });
    });
}

function initConfirmModal() {
    const backdrop = document.getElementById('tm-confirm-backdrop');
    const cancelBtn = document.getElementById('tm-confirm-cancel');
    const submitBtn = document.getElementById('tm-confirm-submit');
    const errEl = document.getElementById('tm-confirm-error');
    if (!backdrop || !cancelBtn || !submitBtn) return;

    const closeModal = () => {
        backdrop.hidden = true;
        pendingConfirmFn = null;
        if (errEl) errEl.hidden = true;
    };

    cancelBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop && !submitBtn.disabled) closeModal();
    });

    submitBtn.addEventListener('click', async () => {
        if (!pendingConfirmFn) return;
        submitBtn.disabled = true;
        cancelBtn.disabled = true;
        if (errEl) errEl.hidden = true;
        try {
            await pendingConfirmFn();
            closeModal();
            await loadAllTeamData();
        } catch (err) {
            if (errEl) {
                errEl.textContent = err?.message || 'Terjadi kesalahan saat memproses aksi.';
                errEl.hidden = false;
            }
        } finally {
            submitBtn.disabled = false;
            cancelBtn.disabled = false;
        }
    });
}

function openConfirmModal({ title, desc, confirmLabel, isDanger, onConfirm }) {
    const backdrop = document.getElementById('tm-confirm-backdrop');
    const titleEl = document.getElementById('tm-confirm-title');
    const descEl = document.getElementById('tm-confirm-desc');
    const submitBtn = document.getElementById('tm-confirm-submit');
    const errEl = document.getElementById('tm-confirm-error');
    if (!backdrop || !titleEl || !descEl || !submitBtn) return;

    titleEl.textContent = title;
    descEl.textContent = desc;
    submitBtn.textContent = confirmLabel;
    submitBtn.className = isDanger ? 'btn btn-danger-outline' : 'btn btn-primary';
    if (errEl) errEl.hidden = true;

    pendingConfirmFn = onConfirm;
    backdrop.hidden = false;
}

function renderGoalsEditor() {
    const list = document.getElementById('tm-goals-list');
    if (!list) return;
    list.innerHTML = '';
    goalsState.forEach((text, idx) => {
        const row = document.createElement('div');
        row.className = 'goal-row';
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 200;
        input.value = text;
        input.placeholder = `Goal ${idx + 1}`;
        input.addEventListener('input', () => {
            goalsState[idx] = input.value;
        });

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'btn btn-danger-outline btn-sm';
        rmBtn.textContent = 'Hapus';
        rmBtn.disabled = goalsState.length <= 1;
        rmBtn.addEventListener('click', () => {
            if (goalsState.length > 1) {
                goalsState.splice(idx, 1);
                renderGoalsEditor();
            }
        });
        row.append(input, rmBtn);
        list.appendChild(row);
    });
}

function renderMembersList() {
    const list = document.getElementById('tm-members-list');
    const summary = document.getElementById('tm-members-summary');
    const tabCount = document.getElementById('tab-members-count');
    if (!list) return;

    const activeMembers = membersData.filter((m) => m.member_status !== 'removed');
    if (summary) summary.textContent = `${activeMembers.length} Anggota Aktif`;
    if (tabCount) tabCount.textContent = String(activeMembers.length);

    if (activeMembers.length === 0) {
        list.innerHTML = '<div class="empty-card">Belum ada anggota tim.</div>';
        return;
    }

    list.innerHTML = '';
    activeMembers.forEach((m) => {
        const prof = m.profiles || {};
        const fullName = `${prof.first_name || ''} ${prof.last_name || ''}`.trim() || 'Mahasiswa';
        const posName = m.is_leader ? 'Ketua Tim' : (m.team_positions?.role_name || 'Belum ditempatkan');

        const card = document.createElement('div');
        card.className = 'item-card';

        if (m.is_leader) {
            card.innerHTML = `
                <div class="item-main">
                    <div class="item-title">
                        <span>${escapeHtml(fullName)}</span>
                        <span class="role-badge is-leader">Team Leader</span>
                    </div>
                    <p class="item-sub">${escapeHtml(prof.university || 'Mahasiswa')} • ${escapeHtml(posName)}</p>
                </div>
            `;
        } else {
            const posOptions = positionsData.map((p) => (
                `<option value="${p.id}"${Number(p.id) === Number(m.position_id) ? ' selected' : ''}>${escapeHtml(p.role_name)}</option>`
            )).join('');

            card.innerHTML = `
                <div class="item-main">
                    <div class="item-title">
                        <span>${escapeHtml(fullName)}</span>
                        <span class="role-badge is-member">Member</span>
                    </div>
                    <p class="item-sub">${escapeHtml(prof.university || 'Mahasiswa')} • Posisi: <strong>${escapeHtml(posName)}</strong></p>
                </div>
                <div class="item-actions">
                    <select class="member-pos-select" aria-label="Pindah posisi ${escapeHtml(fullName)}">${posOptions}</select>
                    <button type="button" class="btn btn-secondary btn-sm" data-move-member>Pindahkan</button>
                    <button type="button" class="btn btn-danger-outline btn-sm" data-remove-member>Keluarkan</button>
                </div>
            `;

            card.querySelector('[data-move-member]')?.addEventListener('click', async () => {
                const newPosId = Number(card.querySelector('.member-pos-select')?.value);
                if (!newPosId) return;
                const { error } = await supabase.rpc('manage_team_member', {
                    p_team_id: teamId,
                    p_member_id: m.id,
                    p_action: 'move',
                    p_new_position_id: newPosId,
                });
                if (error) {
                    showFeedback('tm-members-feedback', false, error.message);
                } else {
                    showFeedback('tm-members-feedback', true, `Posisi ${fullName} berhasil diperbarui.`);
                    await loadAllTeamData();
                }
            });

            card.querySelector('[data-remove-member]')?.addEventListener('click', () => {
                openConfirmModal({
                    title: 'Keluarkan Anggota?',
                    desc: `${fullName} akan dikeluarkan dari tim (riwayat tetap tersimpan).`,
                    confirmLabel: 'Ya, Keluarkan',
                    isDanger: true,
                    onConfirm: async () => {
                        const { error } = await supabase.rpc('manage_team_member', {
                            p_team_id: teamId,
                            p_member_id: m.id,
                            p_action: 'remove',
                        });
                        if (error) throw error;
                    },
                });
            });
        }

        list.appendChild(card);
    });
}

function renderSkillPicker() {
    const picker = document.getElementById('tm-pos-skills-picker');
    if (!picker) return;
    picker.innerHTML = '';
    activeSkills.forEach((s) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `skill-pick-btn${selectedPosSkills.has(Number(s.id)) ? ' is-selected' : ''}`;
        btn.textContent = s.name;
        btn.addEventListener('click', () => {
            const sid = Number(s.id);
            if (selectedPosSkills.has(sid)) selectedPosSkills.delete(sid);
            else selectedPosSkills.add(sid);
            btn.classList.toggle('is-selected', selectedPosSkills.has(sid));
        });
        picker.appendChild(btn);
    });
}

function openPositionForm(pos = null) {
    const wrap = document.getElementById('tm-pos-form-wrap');
    const title = document.getElementById('tm-pos-form-title');
    document.getElementById('tm-pos-id').value = pos ? String(pos.id) : '';
    document.getElementById('tm-pos-name').value = pos ? pos.role_name : '';
    document.getElementById('tm-pos-cap').value = pos ? String(pos.required_members) : '1';
    document.getElementById('tm-pos-desc').value = pos ? (pos.description || '') : '';
    selectedPosSkills = new Set(pos ? (pos.position_skills || []).map((ps) => Number(ps.skills?.id)).filter(Boolean) : []);
    if (title) title.textContent = pos ? `Edit Posisi: ${pos.role_name}` : 'Tambah Posisi Baru';
    renderSkillPicker();
    document.getElementById('tm-pos-feedback').hidden = true;
    if (wrap) wrap.hidden = false;
}

function renderPositionsList() {
    const list = document.getElementById('tm-positions-list');
    if (!list) return;
    if (positionsData.length === 0) {
        list.innerHTML = '<div class="empty-card">Belum ada posisi.</div>';
        return;
    }

    list.innerHTML = '';
    positionsData.forEach((pos) => {
        const cap = capMap.get(Number(pos.id)) || { filled: 0, required: pos.required_members };
        const skills = (pos.position_skills || []).map((ps) => ps.skills?.name).filter(Boolean);
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
            <div class="item-main">
                <div class="item-title">
                    <span>${escapeHtml(pos.role_name)}</span>
                    <span class="count-pill">${cap.filled}/${pos.required_members} Terisi</span>
                </div>
                <p class="item-sub">${escapeHtml(pos.description || '-')}</p>
                <div class="skill-chips">${skills.map((s) => `<span class="skill-chip">${escapeHtml(s)}</span>`).join('')}</div>
            </div>
            <div class="item-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-pos>Edit</button>
                <button type="button" class="btn btn-danger-outline btn-sm" data-delete-pos>Hapus</button>
            </div>
        `;
        card.querySelector('[data-edit-pos]')?.addEventListener('click', () => openPositionForm(pos));
        card.querySelector('[data-delete-pos]')?.addEventListener('click', () => {
            openConfirmModal({
                title: 'Hapus Posisi?',
                desc: `Posisi "${pos.role_name}" akan dihapus permanen jika belum memiliki anggota atau riwayat lamaran.`,
                confirmLabel: 'Ya, Hapus',
                isDanger: true,
                onConfirm: async () => {
                    const { error } = await supabase.rpc('delete_team_position', {
                        p_team_id: teamId,
                        p_position_id: pos.id,
                    });
                    if (error) throw error;
                },
            });
        });
        list.appendChild(card);
    });
}

function renderRequestsList(requests) {
    const list = document.getElementById('tm-requests-list');
    const badge = document.getElementById('tab-requests-count');
    if (badge) {
        badge.textContent = String(requests.length);
        badge.hidden = requests.length === 0;
    }
    if (!list) return;
    if (requests.length === 0) {
        list.innerHTML = '<div class="empty-card">Tidak ada permintaan bergabung yang menunggu keputusan.</div>';
        return;
    }

    list.innerHTML = '';
    requests.forEach((req) => {
        const prof = req.profiles || {};
        const fullName = `${prof.first_name || ''} ${prof.last_name || ''}`.trim() || 'Mahasiswa';
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
            <div class="item-main">
                <div class="item-title">${escapeHtml(fullName)}</div>
                <p class="item-sub">Melamar posisi <strong>${escapeHtml(req.team_positions?.role_name || '-')}</strong></p>
                ${req.message ? `<p class="item-sub">"${escapeHtml(req.message)}"</p>` : ''}
            </div>
            <div class="item-actions">
                <button type="button" class="btn btn-danger-outline btn-sm" data-decline-req>Decline</button>
                <button type="button" class="btn btn-primary btn-sm" data-approve-req>Approve</button>
            </div>
        `;
        card.querySelector('[data-approve-req]')?.addEventListener('click', () => {
            openConfirmModal({
                title: 'Setujui Lamaran?',
                desc: `${fullName} akan bergabung sebagai ${req.team_positions?.role_name || 'anggota'}.`,
                confirmLabel: 'Ya, Approve',
                isDanger: false,
                onConfirm: async () => {
                    const { error } = await supabase.rpc('review_application', {
                        p_application_id: req.id,
                        p_decision: 'accepted',
                    });
                    if (error) throw error;
                },
            });
        });
        card.querySelector('[data-decline-req]')?.addEventListener('click', () => {
            openConfirmModal({
                title: 'Tolak Lamaran?',
                desc: `Lamaran ${fullName} akan ditolak.`,
                confirmLabel: 'Ya, Decline',
                isDanger: true,
                onConfirm: async () => {
                    const { error } = await supabase.rpc('review_application', {
                        p_application_id: req.id,
                        p_decision: 'rejected',
                    });
                    if (error) throw error;
                },
            });
        });
        list.appendChild(card);
    });
}

async function loadAllTeamData() {
    const [teamRes, skillsRes, membersRes, appsRes, waRes] = await Promise.all([
        supabase
            .from('teams')
            .select(`
                id, created_by, name, description, competition_name, competition_category,
                registration_link, resource_link, deadline, competition_deadline, application_deadline, status,
                team_goals ( id, goal_text, sort_order ),
                team_positions ( id, role_name, description, required_members, position_skills ( skills ( id, name ) ) )
            `)
            .eq('id', teamId)
            .maybeSingle(),
        supabase.from('skills').select('id, name').eq('is_active', true).order('name', { ascending: true }),
        supabase
            .from('team_members')
            .select('id, team_id, profile_id, position_id, is_leader, member_status, profiles ( id, first_name, last_name, university ), team_positions ( id, role_name )')
            .eq('team_id', teamId)
            .order('is_leader', { ascending: false }),
        supabase
            .from('applications')
            .select('id, applicant_id, position_id, message, status, created_at, team_positions ( id, role_name ), profiles:applicant_id ( id, first_name, last_name )')
            .eq('team_id', teamId)
            .eq('status', 'pending')
            .order('created_at', { ascending: false }),
        supabase.rpc('get_team_private_contact_for_leader', { p_team_id: teamId }),
    ]);

    if (teamRes.error || !teamRes.data) {
        throw new Error('Tim tidak ditemukan.');
    }
    if (teamRes.data.created_by !== currentUserId) {
        throw new Error('Akses ditolak. Hanya Ketua Tim yang dapat mengelola tim ini.');
    }

    teamData = teamRes.data;
    activeSkills = skillsRes.data || [];
    positionsData = (teamData.team_positions || []).slice().sort((a, b) => a.id - b.id);
    membersData = membersRes.data || [];

    const { data: capData } = await supabase.rpc('get_team_position_capacities', { p_team_ids: [teamId] });
    capMap.clear();
    (capData || []).forEach((r) => {
        capMap.set(Number(r.position_id), { filled: Number(r.filled_slots), required: Number(r.required_members) });
    });

    const totalReq = positionsData.reduce((acc, p) => acc + (Number(p.required_members) || 0), 0);
    const totalFilled = positionsData.reduce((acc, p) => acc + (capMap.get(Number(p.id))?.filled || 0), 0);

    document.getElementById('tm-team-title').textContent = teamData.name;
    document.getElementById('tm-comp-subtitle').textContent = `${teamData.competition_name} • ${teamData.competition_category}`;
    document.getElementById('tm-detail-link').href = `../Explore%20Teams/TeamDetail.html?id=${encodeURIComponent(teamId)}`;
    document.getElementById('tm-capacity-badge').textContent = `${1 + totalFilled}/${1 + totalReq} Anggota`;

    const badge = document.getElementById('tm-status-badge');
    badge.textContent = teamData.status;
    badge.className = `status-badge is-${teamData.status}`;

    // Populate Info Form
    document.getElementById('tm-name').value = teamData.name || '';
    document.getElementById('tm-category').value = teamData.competition_category || '';
    document.getElementById('tm-comp-name').value = teamData.competition_name || '';
    document.getElementById('tm-description').value = teamData.description || '';
    document.getElementById('tm-app-deadline').value = teamData.application_deadline || '';
    document.getElementById('tm-comp-deadline').value = teamData.competition_deadline || '';
    document.getElementById('tm-reg-link').value = teamData.registration_link || '';
    document.getElementById('tm-res-link').value = teamData.resource_link || '';
    document.getElementById('tm-wa-link').value = waRes.data || '';

    const goals = (teamData.team_goals || []).slice().sort((a, b) => a.sort_order - b.sort_order).map((g) => g.goal_text);
    goalsState = goals.length > 0 ? goals : [''];
    renderGoalsEditor();

    // Populate Status Radio
    document.querySelectorAll('input[name="tm-recruitment-status"]').forEach((r) => {
        r.checked = r.value === teamData.status;
    });

    renderMembersList();
    renderPositionsList();
    renderRequestsList(appsRes.data || []);
}

async function initTeamManagement() {
    initMobileBottomNav();
    initTabs();
    initConfirmModal();

    const catSelect = document.getElementById('tm-category');
    if (catSelect) {
        catSelect.innerHTML = COMPETITION_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    }

    const guard = document.getElementById('auth-guard-status');
    const guardText = document.getElementById('auth-guard-text');
    const errBox = document.getElementById('tm-error-banner');
    const app = document.getElementById('tm-app');

    const params = new URLSearchParams(window.location.search);
    teamId = Number(params.get('id'));
    if (!Number.isInteger(teamId) || teamId <= 0) {
        if (guard) guard.hidden = true;
        if (errBox) {
            errBox.textContent = 'ID tim tidak valid.';
            errBox.hidden = false;
        }
        return;
    }

    try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data?.session?.user) {
            if (guardText) guardText.textContent = 'Mengalihkan ke halaman Login...';
            window.location.replace(LOGIN_PAGE_URL);
            return;
        }
        currentUserId = data.session.user.id;
        await loadAllTeamData();
        if (guard) guard.hidden = true;
        if (app) app.hidden = false;
    } catch (err) {
        if (guard) guard.hidden = true;
        if (errBox) {
            errBox.textContent = err?.message || 'Gagal memuat halaman Team Management.';
            errBox.hidden = false;
        }
    }

    document.getElementById('tm-add-goal-btn')?.addEventListener('click', () => {
        if (goalsState.length < 7) {
            goalsState.push('');
            renderGoalsEditor();
        }
    });

    document.getElementById('tm-info-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('tm-save-info-btn');
        btn.disabled = true;
        try {
            const cleanGoals = goalsState.map((g) => g.trim()).filter(Boolean);
            const { error } = await supabase.rpc('update_team_info', {
                p_team_id: teamId,
                p_name: document.getElementById('tm-name').value,
                p_competition_name: document.getElementById('tm-comp-name').value,
                p_competition_category: document.getElementById('tm-category').value,
                p_description: document.getElementById('tm-description').value,
                p_registration_link: document.getElementById('tm-reg-link').value || null,
                p_resource_link: document.getElementById('tm-res-link').value || null,
                p_competition_deadline: document.getElementById('tm-comp-deadline').value || null,
                p_application_deadline: document.getElementById('tm-app-deadline').value || null,
                p_goals: cleanGoals,
                p_whatsapp_link: document.getElementById('tm-wa-link').value || null,
            });
            if (error) throw error;
            showFeedback('tm-info-feedback', true, 'Informasi tim berhasil diperbarui.');
            await loadAllTeamData();
        } catch (err) {
            showFeedback('tm-info-feedback', false, err?.message || 'Gagal menyimpan perubahan.');
        } finally {
            btn.disabled = false;
        }
    });

    document.getElementById('tm-new-pos-btn')?.addEventListener('click', () => openPositionForm(null));
    document.getElementById('tm-pos-cancel-btn')?.addEventListener('click', () => {
        document.getElementById('tm-pos-form-wrap').hidden = true;
    });

    document.getElementById('tm-pos-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('tm-pos-save-btn');
        btn.disabled = true;
        try {
            const posIdVal = document.getElementById('tm-pos-id').value;
            const { error } = await supabase.rpc('upsert_team_position', {
                p_team_id: teamId,
                p_position_id: posIdVal ? Number(posIdVal) : null,
                p_role_name: document.getElementById('tm-pos-name').value,
                p_description: document.getElementById('tm-pos-desc').value,
                p_required_members: Number(document.getElementById('tm-pos-cap').value),
                p_skill_ids: [...selectedPosSkills],
            });
            if (error) throw error;
            document.getElementById('tm-pos-form-wrap').hidden = true;
            await loadAllTeamData();
        } catch (err) {
            showFeedback('tm-pos-feedback', false, err?.message || 'Gagal menyimpan posisi.');
        } finally {
            btn.disabled = false;
        }
    });

    document.getElementById('tm-save-status-btn')?.addEventListener('click', async () => {
        const selected = document.querySelector('input[name="tm-recruitment-status"]:checked')?.value;
        if (!selected) return;
        const btn = document.getElementById('tm-save-status-btn');
        btn.disabled = true;
        try {
            const { error } = await supabase.rpc('update_team_status', {
                p_team_id: teamId,
                p_status: selected,
            });
            if (error) throw error;
            showFeedback('tm-status-feedback', true, `Status rekrutmen diubah menjadi ${selected.toUpperCase()}.`);
            await loadAllTeamData();
        } catch (err) {
            showFeedback('tm-status-feedback', false, err?.message || 'Gagal mengubah status.');
        } finally {
            btn.disabled = false;
        }
    });
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initTeamManagement);
    } else {
        initTeamManagement();
    }
}
