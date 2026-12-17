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
let isLeaderView = false;
let isMemberReadOnly = false;
let teamData = null;
let activeSkills = [];
let positionsData = [];
let membersData = [];
let allAppsData = [];
let capMap = new Map();
let goalsState = [];
let selectedPosSkills = new Set();
let pendingConfirmFn = null;
let toastTimer = null;

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getInitials(firstName, lastName) {
    const f = (firstName || '').trim().charAt(0);
    const l = (lastName || '').trim().charAt(0);
    return (f + l).toUpperCase() || 'ML';
}

function formatRelativeTime(isoDate) {
    if (!isoDate) return '';
    const diffMs = Date.now() - new Date(isoDate).getTime();
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    if (mins < 60) return `${mins} menit lalu`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.floor(hours / 24);
    return `${days} hari lalu`;
}

function showToast(isSuccess, msg) {
    const el = document.getElementById('tm-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `tm-toast ${isSuccess ? 'is-success' : 'is-error'}`;
    el.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        el.hidden = true;
    }, 4500);
}

function showFeedback(elId, isSuccess, msg) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.textContent = msg;
    el.className = `form-feedback ${isSuccess ? 'is-success' : 'is-error'}`;
    el.hidden = false;
}

const TAB_TO_HASH = {
    info: 'information',
    members: 'members',
    positions: 'positions',
    requests: 'recruitment',
    settings: 'settings',
};

const HASH_TO_TAB = {
    information: 'info',
    info: 'info',
    members: 'members',
    positions: 'positions',
    recruitment: 'requests',
    requests: 'requests',
    settings: 'settings',
};

function initTabs() {
    const tabs = document.querySelectorAll('.tm-tab');
    const panels = document.querySelectorAll('.tm-panel');

    const activateTab = (tabKey, updateHash = false) => {
        const resolved = TAB_TO_HASH[tabKey] ? tabKey : 'info';
        tabs.forEach((t) => {
            const active = t.getAttribute('data-tab') === resolved;
            t.classList.toggle('is-active', active);
            t.setAttribute('aria-selected', String(active));
        });
        panels.forEach((p) => {
            p.hidden = p.id !== `panel-${resolved}`;
        });
        if (updateHash) {
            const hashName = TAB_TO_HASH[resolved];
            const nextUrl = `${window.location.pathname}${window.location.search}#${hashName}`;
            window.history.replaceState(null, '', nextUrl);
        }
    };

    const getTabFromHash = () => {
        const raw = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
        return HASH_TO_TAB[raw] || 'info';
    };

    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const target = tab.getAttribute('data-tab');
            activateTab(target, true);
        });
    });

    window.addEventListener('hashchange', () => {
        activateTab(getTabFromHash(), false);
    });

    activateTab(getTabFromHash(), false);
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

    const activeMembers = membersData.filter((m) => m.member_status === 'active');
    if (summary) summary.textContent = `${activeMembers.length} Anggota Resmi`;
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

        if (m.is_leader || isMemberReadOnly) {
            card.innerHTML = `
                <div class="item-main">
                    <div class="item-title">
                        <span>${escapeHtml(fullName)}</span>
                        <span class="role-badge ${m.is_leader ? 'is-leader' : 'is-member'}">${m.is_leader ? 'Team Leader' : 'Member'}</span>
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
            ${isMemberReadOnly ? '' : `
            <div class="item-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-pos>Edit</button>
                <button type="button" class="btn btn-danger-outline btn-sm" data-delete-pos>Hapus</button>
            </div>`}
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

function getRoleDraftCounts(posId) {
    const activeCount = membersData.filter((m) => !m.is_leader && m.member_status === 'active' && Number(m.position_id) === Number(posId)).length;
    const draftCount = membersData.filter((m) => !m.is_leader && m.member_status === 'provisional' && Number(m.position_id) === Number(posId)).length;
    return { activeCount, draftCount, total: activeCount + draftCount };
}

function buildRoleSelectOptions(selectedPosId = null, excludeProfileId = null) {
    return positionsData.map((p) => {
        const used = membersData.filter((m) => (
            !m.is_leader
            && Number(m.position_id) === Number(p.id)
            && (m.member_status === 'active' || m.member_status === 'provisional')
            && m.profile_id !== excludeProfileId
        )).length;
        const isFull = used >= Number(p.required_members);
        const isSelected = selectedPosId !== null && Number(p.id) === Number(selectedPosId);
        return `<option value="${p.id}"${isSelected ? ' selected' : ''}${isFull && !isSelected ? ' disabled' : ''}>${escapeHtml(p.role_name)} (${used}/${p.required_members})${isFull && !isSelected ? ' - Penuh' : ''}</option>`;
    }).join('');
}

function renderRequestsList(requests) {
    const list = document.getElementById('tm-requests-list');
    const badge = document.getElementById('tab-requests-count');
    const summary = document.getElementById('tm-requests-summary');
    if (badge) {
        badge.textContent = String(requests.length);
        badge.hidden = requests.length === 0;
    }
    if (summary) summary.textContent = `${requests.length} Pending`;
    if (!list) return;
    if (requests.length === 0) {
        list.innerHTML = '<div class="empty-card">Tidak ada lamaran baru yang menunggu seleksi awal.</div>';
        return;
    }

    const isFinalized = Boolean(teamData?.recruitment_finalized_at);
    list.innerHTML = '';
    requests.forEach((req) => {
        const prof = req.profiles || {};
        const fullName = `${prof.first_name || ''} ${prof.last_name || ''}`.trim() || 'Mahasiswa';
        const initials = getInitials(prof.first_name, prof.last_name);
        const skills = (prof.profile_skills || []).map((ps) => ps.skills?.name).filter(Boolean);
        const card = document.createElement('div');
        card.className = 'cand-card';
        card.innerHTML = `
            <div class="cand-top-row">
                <div class="cand-header">
                    <div class="cand-avatar">${escapeHtml(initials)}</div>
                    <div>
                        <div class="item-title">
                            <span>${escapeHtml(fullName)}</span>
                            <span class="source-badge is-applied">${escapeHtml(req.team_positions?.role_name || '-')}</span>
                        </div>
                        <div class="cand-meta">${escapeHtml(prof.university || 'Mahasiswa')} • ${escapeHtml(formatRelativeTime(req.created_at))}</div>
                    </div>
                </div>
            </div>
            ${req.message ? `<div class="cand-intro">"${escapeHtml(req.message)}"</div>` : ''}
            ${skills.length > 0 ? `<div class="skill-chips" style="margin-top:0;">${skills.map((s) => `<span class="skill-chip">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
            <div class="cand-footer-actions">
                <a href="../Talent/TalentProfile.html?id=${encodeURIComponent(req.applicant_id)}" class="btn btn-secondary btn-sm">View Profile</a>
                <button type="button" class="btn btn-danger-outline btn-sm" data-reject-req${isFinalized ? ' disabled' : ''}>Reject</button>
                <button type="button" class="btn btn-primary btn-sm" data-shortlist-req${isFinalized ? ' disabled' : ''}>Shortlist</button>
            </div>
        `;
        card.querySelector('[data-shortlist-req]')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
                const { error } = await supabase.rpc('screen_application', {
                    p_application_id: req.id,
                    p_decision: 'shortlist',
                });
                if (error) throw error;
                showToast(true, `${fullName} berhasil dimasukkan ke Candidate Pool.`);
                await loadAllTeamData();
            } catch (err) {
                showToast(false, err?.message || 'Gagal memasukkan kandidat ke Candidate Pool.');
                btn.disabled = false;
            }
        });
        card.querySelector('[data-reject-req]')?.addEventListener('click', () => {
            openConfirmModal({
                title: 'Tolak Lamaran?',
                desc: `Lamaran ${fullName} akan ditolak pada tahap seleksi awal.`,
                confirmLabel: 'Ya, Reject',
                isDanger: true,
                onConfirm: async () => {
                    const { error } = await supabase.rpc('screen_application', {
                        p_application_id: req.id,
                        p_decision: 'reject',
                    });
                    if (error) throw error;
                    showToast(true, `Lamaran ${fullName} telah ditolak.`);
                },
            });
        });
        list.appendChild(card);
    });
}

function renderCandidatePool() {
    const list = document.getElementById('tm-pool-list');
    const summary = document.getElementById('tm-pool-summary');
    const searchQuery = (document.getElementById('tm-pool-search')?.value || '').trim().toLowerCase();
    const allPoolMembers = membersData.filter((m) => !m.is_leader && m.member_status === 'waiting_assignment');
    const poolMembers = searchQuery
        ? allPoolMembers.filter((m) => {
            const prof = m.profiles || {};
            const name = `${prof.first_name || ''} ${prof.last_name || ''}`.trim().toLowerCase();
            return name.includes(searchQuery);
        })
        : allPoolMembers;

    if (summary) summary.textContent = `${allPoolMembers.length} Kandidat`;
    if (!list) return;

    if (allPoolMembers.length === 0) {
        list.innerHTML = '<div class="empty-card">Candidate Pool masih kosong. Shortlist pelamar di atas atau undang kandidat.</div>';
        return;
    }
    if (poolMembers.length === 0) {
        list.innerHTML = '<div class="empty-card">Tidak ada kandidat di Candidate Pool yang cocok dengan pencarian.</div>';
        return;
    }

    const isFinalized = Boolean(teamData?.recruitment_finalized_at);
    list.innerHTML = '';
    poolMembers.forEach((m) => {
        const prof = m.profiles || {};
        const fullName = `${prof.first_name || ''} ${prof.last_name || ''}`.trim() || 'Mahasiswa';
        const initials = getInitials(prof.first_name, prof.last_name);
        const skills = (prof.profile_skills || []).map((ps) => ps.skills?.name).filter(Boolean);
        const relatedApp = allAppsData.find((a) => a.applicant_id === m.profile_id);
        const preferredPosId = relatedApp?.position_id || null;
        const sourceBadge = relatedApp
            ? `<span class="source-badge is-applied">Applied: ${escapeHtml(relatedApp.team_positions?.role_name || '-')}</span>`
            : '<span class="source-badge">Invited</span>';

        const card = document.createElement('div');
        card.className = 'cand-card';
        if (!isFinalized) {
            card.draggable = true;
            card.dataset.profileId = m.profile_id;
            card.addEventListener('dragstart', (e) => {
                e.dataTransfer?.setData('text/plain', JSON.stringify({ profileId: m.profile_id, fullName }));
                if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
            });
        }
        card.innerHTML = `
            <div class="cand-top-row">
                <div class="cand-header">
                    <div class="cand-avatar">${escapeHtml(initials)}</div>
                    <div>
                        <div class="item-title">
                            <span>${escapeHtml(fullName)}</span>
                            ${sourceBadge}
                        </div>
                        <div class="cand-meta">${escapeHtml(prof.university || 'Mahasiswa')}</div>
                    </div>
                </div>
                <a href="../Talent/TalentProfile.html?id=${encodeURIComponent(m.profile_id)}" class="btn btn-secondary btn-sm">Profile</a>
            </div>
            ${skills.length > 0 ? `<div class="skill-chips" style="margin-top:0;">${skills.map((s) => `<span class="skill-chip">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
            <div class="cand-footer-actions">
                <select class="pool-role-select" aria-label="Pilih role draft untuk ${escapeHtml(fullName)}"${isFinalized ? ' disabled' : ''}>
                    <option value="">-- Pilih Role Draft --</option>
                    ${buildRoleSelectOptions(preferredPosId, m.profile_id)}
                </select>
                <button type="button" class="btn btn-primary btn-sm" data-assign-draft${isFinalized ? ' disabled' : ''}>Assign to Role</button>
            </div>
        `;

        card.querySelector('[data-assign-draft]')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const posId = Number(card.querySelector('.pool-role-select')?.value);
            if (!posId) {
                showToast(false, 'Pilih role terlebih dahulu sebelum menempatkan ke Draft.');
                return;
            }
            btn.disabled = true;
            try {
                const { error } = await supabase.rpc('update_draft_assignment', {
                    p_team_id: teamId,
                    p_profile_id: m.profile_id,
                    p_position_id: posId,
                });
                if (error) throw error;
                showToast(true, `${fullName} berhasil ditempatkan ke Draft Team Composition.`);
                await loadAllTeamData();
            } catch (err) {
                showToast(false, err?.message || 'Gagal menempatkan kandidat ke Draft.');
                btn.disabled = false;
            }
        });

        list.appendChild(card);
    });
}

function renderDraftComposition() {
    const list = document.getElementById('tm-draft-list');
    const pillsWrap = document.getElementById('tm-role-capacity-pills');
    const summary = document.getElementById('tm-draft-summary');
    const stageBadge = document.getElementById('tm-recruit-stage-badge');
    const finalizeStatusPill = document.getElementById('tm-finalize-status-pill');
    const finalizeSummary = document.getElementById('tm-finalize-summary');
    const statTotal = document.getElementById('tm-stat-total');
    const statSelected = document.getElementById('tm-stat-selected');
    const statUnselected = document.getElementById('tm-stat-unselected');

    const draftMembers = membersData.filter((m) => !m.is_leader && m.member_status === 'provisional');
    const poolCount = membersData.filter((m) => !m.is_leader && m.member_status === 'waiting_assignment').length;
    const pendingCount = allAppsData.filter((a) => a.status === 'pending').length;
    const totalCandidates = draftMembers.length + poolCount + pendingCount;
    const unselectedCount = poolCount + pendingCount;
    const isFinalized = Boolean(teamData?.recruitment_finalized_at);

    if (summary) summary.textContent = `${draftMembers.length} Draft`;
    if (stageBadge) {
        stageBadge.textContent = isFinalized ? 'Finalized' : 'In Progress';
        stageBadge.classList.toggle('is-finalized', isFinalized);
    }
    if (finalizeStatusPill) {
        finalizeStatusPill.textContent = isFinalized ? 'Finalized' : 'In Progress';
        finalizeStatusPill.classList.toggle('is-finalized', isFinalized);
    }
    if (statTotal) statTotal.textContent = String(totalCandidates);
    if (statSelected) statSelected.textContent = String(draftMembers.length);
    if (statUnselected) statUnselected.textContent = String(unselectedCount);
    if (finalizeSummary) {
        finalizeSummary.textContent = isFinalized
            ? 'Rekrutmen tim ini sudah difinalisasi. Seluruh anggota terpilih telah resmi bergabung.'
            : 'Kandidat dalam Draft Team Composition akan resmi menjadi anggota tim setelah finalisasi.';
    }
    const finalizeBtn = document.getElementById('tm-finalize-btn');
    if (finalizeBtn) {
        finalizeBtn.disabled = isFinalized;
        finalizeBtn.hidden = isFinalized;
    }

    if (pillsWrap) {
        pillsWrap.innerHTML = positionsData.map((pos) => {
            const counts = getRoleDraftCounts(pos.id);
            const isFull = counts.total >= Number(pos.required_members);
            return `<span class="role-cap-pill${isFull ? ' is-full' : ''}">${escapeHtml(pos.role_name)} ${counts.total}/${pos.required_members}</span>`;
        }).join('');
    }

    if (!list) return;
    if (positionsData.length === 0) {
        list.innerHTML = '<div class="empty-card">Belum ada posisi yang dibuka.</div>';
        return;
    }

    list.innerHTML = '';
    positionsData.forEach((pos) => {
        const counts = getRoleDraftCounts(pos.id);
        const pct = Math.min(100, Math.round((counts.total / Math.max(1, Number(pos.required_members))) * 100));
        const roleMembers = membersData.filter((m) => (
            !m.is_leader
            && Number(m.position_id) === Number(pos.id)
            && (m.member_status === 'active' || m.member_status === 'provisional')
        ));

        const roleCard = document.createElement('div');
        roleCard.className = 'draft-role-card';
        roleCard.innerHTML = `
            <div class="draft-role-head">
                <span class="draft-role-title">${escapeHtml(pos.role_name)}</span>
                <span class="count-pill">${counts.total}/${pos.required_members} Filled</span>
            </div>
            <div class="draft-progress-track"><div class="draft-progress-fill" style="width:${pct}%"></div></div>
            <div class="draft-slot-list"></div>
        `;

        if (!isFinalized) {
            roleCard.addEventListener('dragover', (e) => {
                e.preventDefault();
                roleCard.classList.add('is-drag-over');
            });
            roleCard.addEventListener('dragleave', () => {
                roleCard.classList.remove('is-drag-over');
            });
            roleCard.addEventListener('drop', async (e) => {
                e.preventDefault();
                roleCard.classList.remove('is-drag-over');
                try {
                    const payload = JSON.parse(e.dataTransfer?.getData('text/plain') || '{}');
                    if (!payload.profileId) return;
                    const { error } = await supabase.rpc('update_draft_assignment', {
                        p_team_id: teamId,
                        p_profile_id: payload.profileId,
                        p_position_id: pos.id,
                    });
                    if (error) throw error;
                    showToast(true, `${payload.fullName || 'Kandidat'} ditempatkan ke ${pos.role_name}.`);
                    await loadAllTeamData();
                } catch (err) {
                    showToast(false, err?.message || 'Gagal menempatkan kandidat ke role ini.');
                }
            });
        }

        const slotList = roleCard.querySelector('.draft-slot-list');
        if (roleMembers.length === 0) {
            slotList.innerHTML = '<div class="draft-drop-hint">Drag kandidat dari Candidate Pool ke sini atau gunakan tombol Assign</div>';
        } else {
            roleMembers.forEach((m) => {
                const prof = m.profiles || {};
                const fullName = `${prof.first_name || ''} ${prof.last_name || ''}`.trim() || 'Mahasiswa';
                const row = document.createElement('div');
                row.className = 'draft-member-row';

                if (m.member_status === 'active') {
                    row.innerHTML = `
                        <div class="draft-member-top">
                            <strong>${escapeHtml(fullName)}</strong>
                            <span class="role-badge is-member">Official Member</span>
                        </div>
                    `;
                } else {
                    row.innerHTML = `
                        <div class="draft-member-top">
                            <strong>${escapeHtml(fullName)}</strong>
                            <span class="source-badge is-draft">Draft</span>
                        </div>
                        <div class="draft-member-controls">
                            <select class="draft-change-select" aria-label="Ubah role ${escapeHtml(fullName)}"${isFinalized ? ' disabled' : ''}>
                                ${buildRoleSelectOptions(pos.id, m.profile_id)}
                            </select>
                            <button type="button" class="btn btn-secondary btn-sm" data-change-draft${isFinalized ? ' disabled' : ''}>Change Role</button>
                            <button type="button" class="btn btn-danger-outline btn-sm" data-return-pool${isFinalized ? ' disabled' : ''}>Return to Pool</button>
                        </div>
                    `;

                    row.querySelector('[data-change-draft]')?.addEventListener('click', async (e) => {
                        const btn = e.currentTarget;
                        const newPosId = Number(row.querySelector('.draft-change-select')?.value);
                        if (!newPosId || newPosId === Number(pos.id)) return;
                        btn.disabled = true;
                        try {
                            const { error } = await supabase.rpc('update_draft_assignment', {
                                p_team_id: teamId,
                                p_profile_id: m.profile_id,
                                p_position_id: newPosId,
                            });
                            if (error) throw error;
                            showToast(true, `Role draft ${fullName} berhasil diubah.`);
                            await loadAllTeamData();
                        } catch (err) {
                            showToast(false, err?.message || 'Gagal mengubah role draft.');
                            btn.disabled = false;
                        }
                    });

                    row.querySelector('[data-return-pool]')?.addEventListener('click', async (e) => {
                        const btn = e.currentTarget;
                        btn.disabled = true;
                        try {
                            const { error } = await supabase.rpc('update_draft_assignment', {
                                p_team_id: teamId,
                                p_profile_id: m.profile_id,
                                p_position_id: null,
                            });
                            if (error) throw error;
                            showToast(true, `${fullName} dikembalikan ke Candidate Pool.`);
                            await loadAllTeamData();
                        } catch (err) {
                            showToast(false, err?.message || 'Gagal mengembalikan kandidat ke Candidate Pool.');
                            btn.disabled = false;
                        }
                    });
                }
                slotList.appendChild(row);
            });
        }

        list.appendChild(roleCard);
    });
}

async function loadAllTeamData() {
    const [teamRes, skillsRes, membersRes, appsRes, waRes] = await Promise.all([
        supabase
            .from('teams')
            .select(`
                id, created_by, name, description, competition_name, competition_category,
                registration_link, resource_link, deadline, competition_deadline, application_deadline, status, recruitment_finalized_at, same_institution_only,
                team_goals ( id, goal_text, sort_order ),
                team_positions ( id, role_name, description, required_members, position_skills ( skills ( id, name ) ) )
            `)
            .eq('id', teamId)
            .maybeSingle(),
        supabase.from('skills').select('id, name').eq('is_active', true).order('name', { ascending: true }),
        supabase
            .from('team_members')
            .select('id, team_id, profile_id, position_id, is_leader, member_status, profiles ( id, first_name, last_name, university, profile_skills ( skills ( id, name ) ) ), team_positions ( id, role_name )')
            .eq('team_id', teamId)
            .order('is_leader', { ascending: false }),
        supabase
            .from('applications')
            .select('id, applicant_id, position_id, message, status, created_at, team_positions ( id, role_name ), profiles:applicant_id ( id, first_name, last_name, university, profile_skills ( skills ( id, name ) ) )')
            .eq('team_id', teamId)
            .order('created_at', { ascending: false }),
        supabase.rpc('get_team_private_contact_for_leader', { p_team_id: teamId }),
    ]);

    if (teamRes.error || !teamRes.data) {
        throw new Error('Tim tidak ditemukan.');
    }

    const fetchedTeam = teamRes.data;
    const fetchedMembers = membersRes.data || [];
    isLeaderView = fetchedTeam.created_by === currentUserId;
    const isOfficialActiveMember = Boolean(
        !isLeaderView
        && fetchedTeam.recruitment_finalized_at
        && fetchedMembers.some((m) => m.profile_id === currentUserId && !m.is_leader && m.member_status === 'active'),
    );
    isMemberReadOnly = !isLeaderView && isOfficialActiveMember;

    if (!isLeaderView && !isMemberReadOnly) {
        throw new Error('Akses ditolak. Hanya Ketua Tim atau anggota resmi tim yang telah difinalisasi yang dapat membuka halaman ini.');
    }

    // Ambil WhatsApp contact sesuai peran (leader atau active member finalized team)
    let resolvedWaLink = waRes.data || '';
    if (isMemberReadOnly) {
        const { data: memberWa } = await supabase.rpc('get_team_private_contact_for_member', { p_team_id: teamId });
        resolvedWaLink = memberWa || '';
    }

    teamData = fetchedTeam;
    activeSkills = skillsRes.data || [];
    positionsData = (teamData.team_positions || []).slice().sort((a, b) => a.id - b.id);
    membersData = fetchedMembers;
    allAppsData = isLeaderView ? (appsRes.data || []) : [];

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
    document.getElementById('tm-wa-link').value = resolvedWaLink;
    const waOpenLink = document.getElementById('tm-wa-open-link');
    if (waOpenLink) {
        if (resolvedWaLink) {
            waOpenLink.href = resolvedWaLink;
            waOpenLink.hidden = false;
        } else {
            waOpenLink.hidden = true;
        }
    }
    const memberViewBadge = document.getElementById('tm-member-view-badge');
    if (memberViewBadge) memberViewBadge.hidden = !isMemberReadOnly;
    const isSameInst = Boolean(teamData.same_institution_only);
    const canEditSameInst = teamData.status === 'open' && !teamData.recruitment_finalized_at;
    document.querySelectorAll('input[name="tm-same-inst"]').forEach((r) => {
        r.checked = (r.value === 'true') === isSameInst;
        r.disabled = !canEditSameInst;
    });

    const goals = (teamData.team_goals || []).slice().sort((a, b) => a.sort_order - b.sort_order).map((g) => g.goal_text);
    goalsState = goals.length > 0 ? goals : [''];
    renderGoalsEditor();

    const isCompleted = teamData.status === 'completed';
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const isAppDeadlinePassed = Boolean(teamData.application_deadline && todayIso > teamData.application_deadline);

    // Lock Team Information, Positions, Settings & Delete controls when Completed OR Member Read-Only
    const isReadOnlyMode = isCompleted || isMemberReadOnly;
    const infoForm = document.getElementById('tm-info-form');
    if (infoForm) {
        infoForm.querySelectorAll('input, select, textarea, button').forEach((el) => {
            el.disabled = isReadOnlyMode;
            if (isMemberReadOnly && el.tagName === 'BUTTON') el.hidden = true;
        });
    }
    const newPosBtn = document.getElementById('tm-new-pos-btn');
    if (newPosBtn) {
        newPosBtn.disabled = isReadOnlyMode;
        newPosBtn.hidden = isMemberReadOnly;
    }
    const deleteTeamBtn = document.getElementById('tm-delete-team-btn');
    if (deleteTeamBtn) {
        deleteTeamBtn.closest('.tm-card').hidden = isMemberReadOnly;
    }
    const saveStatusBtnEl = document.getElementById('tm-save-status-btn');
    if (saveStatusBtnEl && isMemberReadOnly) saveStatusBtnEl.hidden = true;
    const saveAchBtnEl = document.getElementById('tm-save-ach-btn');
    if (saveAchBtnEl && isMemberReadOnly) saveAchBtnEl.hidden = true;
    if (isMemberReadOnly) {
        document.getElementById('tm-ach-form')?.querySelectorAll('input, select').forEach((el) => { el.disabled = true; });
    }

    // Populate Status Radio with Completed final-state & application_deadline rules
    const statusLockNote = document.getElementById('tm-status-lock-note');
    const saveStatusBtn = document.getElementById('tm-save-status-btn');
    document.querySelectorAll('input[name="tm-recruitment-status"]').forEach((r) => {
        r.checked = r.value === teamData.status;
        if (isCompleted) {
            r.disabled = true;
        } else if (r.value === 'open' && isAppDeadlinePassed) {
            r.disabled = true;
        } else {
            r.disabled = false;
        }
    });
    if (saveStatusBtn) saveStatusBtn.disabled = isCompleted;
    if (statusLockNote) {
        if (isCompleted) {
            statusLockNote.textContent = 'Status tim sudah Completed (Final). Informasi tim, anggota, posisi, dan rekrutmen terkunci permanen. Anda tetap dapat mencatat/memperbarui Hasil Kompetisi atau menghapus tim.';
            statusLockNote.hidden = false;
        } else if (isAppDeadlinePassed) {
            statusLockNote.textContent = `Deadline lamaran (${teamData.application_deadline}) telah berakhir. Status Open tidak dapat dipilih lagi.`;
            statusLockNote.hidden = false;
        } else {
            statusLockNote.hidden = true;
        }
    }

    // Populate Competition Achievement form (only editable when status === 'completed')
    const achLockedNote = document.getElementById('tm-ach-locked-note');
    const achForm = document.getElementById('tm-ach-form');
    const achDateInput = document.getElementById('tm-ach-date');
    const achDateHint = document.getElementById('tm-ach-date-hint');
    const achSaveBtn = document.getElementById('tm-save-ach-btn');
    if (achLockedNote) achLockedNote.hidden = isCompleted;
    if (achForm) {
        achForm.hidden = !isCompleted;
        if (isCompleted) {
            const rawCompDeadline = teamData.competition_deadline
                || (teamData.deadline ? String(teamData.deadline).slice(0, 10) : '');
            if (rawCompDeadline && achDateInput) {
                const [y, m, d] = rawCompDeadline.split('-').map(Number);
                const minDt = new Date(Date.UTC(y, m - 1, d + 1));
                const minIso = minDt.toISOString().slice(0, 10);
                achDateInput.min = minIso;
                achDateInput.disabled = false;
                if (achSaveBtn) achSaveBtn.disabled = false;
                if (achDateHint) achDateHint.textContent = `Harus setelah deadline lomba (${rawCompDeadline}), minimal ${minIso}.`;
            } else if (achDateInput) {
                achDateInput.removeAttribute('min');
                achDateInput.disabled = true;
                if (achSaveBtn) achSaveBtn.disabled = true;
                if (achDateHint) achDateHint.textContent = 'Deadline lomba (Competition Deadline) belum diatur. Lengkapi di tab Team Information terlebih dahulu.';
            }

            const { data: achData } = await supabase
                .from('team_achievements')
                .select('competition_name, achievement_type, custom_achievement_label, competition_date, proof_url')
                .eq('team_id', teamId)
                .maybeSingle();
            document.getElementById('tm-ach-comp-name').value = achData?.competition_name || teamData.competition_name || '';
            document.getElementById('tm-ach-type').value = achData?.achievement_type || 'juara_1';
            if (achDateInput) achDateInput.value = achData?.competition_date || '';
            document.getElementById('tm-ach-custom').value = achData?.custom_achievement_label || '';
            document.getElementById('tm-ach-proof').value = achData?.proof_url || '';
            const customWrap = document.getElementById('tm-ach-custom-wrap');
            if (customWrap) customWrap.hidden = (document.getElementById('tm-ach-type').value !== 'other');
        }
    }

    renderMembersList();
    renderPositionsList();
    renderRequestsList(allAppsData.filter((a) => a.status === 'pending'));
    renderCandidatePool();
    renderDraftComposition();
}

function initHowItWorksModal() {
    const triggerBtn = document.getElementById('tm-how-it-works-btn');
    const backdrop = document.getElementById('tm-how-modal-backdrop');
    const closeX = document.getElementById('tm-how-close-x');
    const closeBtn = document.getElementById('tm-how-close-btn');
    if (!triggerBtn || !backdrop) return;

    const closeModal = () => {
        backdrop.hidden = true;
    };

    triggerBtn.addEventListener('click', () => {
        backdrop.hidden = false;
    });
    closeX?.addEventListener('click', closeModal);
    closeBtn?.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !backdrop.hidden) closeModal();
    });
}

function initFinalizeWorkflow() {
    const triggerBtn = document.getElementById('tm-finalize-btn');
    const reviewBackdrop = document.getElementById('tm-finalize-review-backdrop');
    const reviewCloseX = document.getElementById('tm-fin-review-close-x');
    const reviewCancel = document.getElementById('tm-fin-review-cancel');
    const reviewNext = document.getElementById('tm-fin-review-next');

    const confirmBackdrop = document.getElementById('tm-finalize-confirm-backdrop');
    const confirmBack = document.getElementById('tm-fin-confirm-back');
    const confirmSubmit = document.getElementById('tm-fin-confirm-submit');
    const confirmErr = document.getElementById('tm-fin-confirm-error');

    const successBackdrop = document.getElementById('tm-finalize-success-backdrop');
    const successDone = document.getElementById('tm-fin-success-done');

    if (!triggerBtn || !reviewBackdrop || !confirmBackdrop || !successBackdrop) return;

    let isFinalizing = false;

    const openReviewModal = () => {
        if (teamData?.recruitment_finalized_at) return;
        const draftMembers = membersData.filter((m) => !m.is_leader && m.member_status === 'provisional');
        const poolCount = membersData.filter((m) => !m.is_leader && m.member_status === 'waiting_assignment').length;
        const pendingCount = allAppsData.filter((a) => a.status === 'pending').length;

        const selCountEl = document.getElementById('tm-fin-selected-count');
        const rejCountEl = document.getElementById('tm-fin-rejected-count');
        const selListEl = document.getElementById('tm-fin-selected-list');

        if (selCountEl) selCountEl.textContent = String(draftMembers.length);
        if (rejCountEl) rejCountEl.textContent = String(poolCount + pendingCount);
        if (selListEl) {
            if (draftMembers.length === 0) {
                selListEl.innerHTML = '<li><span class="helper-text">Belum ada kandidat di Draft Team Composition.</span></li>';
            } else {
                selListEl.innerHTML = draftMembers.map((m) => {
                    const prof = m.profiles || {};
                    const name = `${prof.first_name || ''} ${prof.last_name || ''}`.trim() || 'Mahasiswa';
                    const role = m.team_positions?.role_name || '-';
                    return `<li><strong>${escapeHtml(name)}</strong><span class="source-badge is-applied">${escapeHtml(role)}</span></li>`;
                }).join('');
            }
        }

        reviewBackdrop.hidden = false;
    };

    triggerBtn.addEventListener('click', openReviewModal);
    reviewCloseX?.addEventListener('click', () => { reviewBackdrop.hidden = true; });
    reviewCancel?.addEventListener('click', () => { reviewBackdrop.hidden = true; });
    reviewBackdrop.addEventListener('click', (e) => {
        if (e.target === reviewBackdrop) reviewBackdrop.hidden = true;
    });

    // Step 1 -> Step 2 (NO RPC call here)
    reviewNext?.addEventListener('click', () => {
        reviewBackdrop.hidden = true;
        if (confirmErr) confirmErr.hidden = true;
        confirmBackdrop.hidden = false;
    });

    // Step 2 -> Go Back to Step 1
    confirmBack?.addEventListener('click', () => {
        if (isFinalizing) return;
        confirmBackdrop.hidden = true;
        reviewBackdrop.hidden = false;
    });

    // Step 2 -> Execute finalize_team_recruitment RPC
    confirmSubmit?.addEventListener('click', async () => {
        if (isFinalizing || teamData?.recruitment_finalized_at) return;
        isFinalizing = true;
        confirmSubmit.disabled = true;
        if (confirmBack) confirmBack.disabled = true;
        confirmSubmit.textContent = 'Finalizing...';
        if (confirmErr) confirmErr.hidden = true;

        try {
            const { data: result, error: rpcErr } = await supabase.rpc('finalize_team_recruitment', {
                p_team_id: teamId,
            });
            if (rpcErr) throw rpcErr;

            // Non-blocking finalization email notification (server determines recipients from DB)
            try {
                await supabase.functions.invoke('notify-recruitment-finalized', {
                    body: { team_id: teamId },
                });
            } catch (emailErr) {
                console.warn('[TeamLab] Finalization email notification skipped/failed:', emailErr);
            }

            confirmBackdrop.hidden = true;
            await loadAllTeamData();
            successBackdrop.hidden = false;
        } catch (err) {
            if (confirmErr) {
                confirmErr.textContent = err?.message || 'Gagal memfinalisasi rekrutmen.';
                confirmErr.hidden = false;
            }
        } finally {
            isFinalizing = false;
            confirmSubmit.disabled = false;
            if (confirmBack) confirmBack.disabled = false;
            confirmSubmit.textContent = 'Yes, Finalize Recruitment';
        }
    });

    successDone?.addEventListener('click', () => {
        successBackdrop.hidden = true;
    });
    successBackdrop.addEventListener('click', (e) => {
        if (e.target === successBackdrop) successBackdrop.hidden = true;
    });
}

async function initTeamManagement() {
    initMobileBottomNav();
    initTabs();
    initConfirmModal();
    initHowItWorksModal();
    initFinalizeWorkflow();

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

    document.getElementById('tm-pool-search')?.addEventListener('input', () => {
        renderCandidatePool();
    });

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
                p_same_institution_only: document.querySelector('input[name="tm-same-inst"]:checked')?.value === 'true',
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

    document.getElementById('tm-ach-type')?.addEventListener('change', (e) => {
        const customWrap = document.getElementById('tm-ach-custom-wrap');
        if (customWrap) customWrap.hidden = e.target.value !== 'other';
    });

    document.getElementById('tm-ach-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('tm-save-ach-btn');
        const rawCompDeadline = teamData?.competition_deadline
            || (teamData?.deadline ? String(teamData.deadline).slice(0, 10) : '');
        const compDate = (document.getElementById('tm-ach-date')?.value || '').trim();
        const proofUrl = (document.getElementById('tm-ach-proof')?.value || '').trim();
        const achType = document.getElementById('tm-ach-type').value;

        if (!rawCompDeadline) {
            showFeedback('tm-ach-feedback', false, 'Deadline lomba (Competition Deadline) belum diatur pada informasi tim.');
            return;
        }
        if (!compDate) {
            showFeedback('tm-ach-feedback', false, 'Tanggal kompetisi wajib diisi.');
            return;
        }
        if (compDate <= rawCompDeadline) {
            showFeedback('tm-ach-feedback', false, `Tanggal kompetisi harus setelah deadline lomba (${rawCompDeadline}).`);
            return;
        }
        if (!proofUrl) {
            showFeedback('tm-ach-feedback', false, 'Tautan bukti / pengumuman wajib diisi.');
            return;
        }
        if (!/^https?:\/\//i.test(proofUrl)) {
            showFeedback('tm-ach-feedback', false, 'Tautan bukti / pengumuman harus diawali http:// atau https://');
            return;
        }

        btn.disabled = true;
        try {
            const { error } = await supabase.rpc('upsert_team_achievement', {
                p_team_id: teamId,
                p_competition_name: document.getElementById('tm-ach-comp-name').value,
                p_achievement_type: achType,
                p_custom_label: achType === 'other' ? document.getElementById('tm-ach-custom').value : null,
                p_competition_date: compDate,
                p_proof_url: proofUrl,
            });
            if (error) throw error;
            showFeedback('tm-ach-feedback', true, 'Pencapaian kompetisi berhasil disimpan.');
            await loadAllTeamData();
        } catch (err) {
            showFeedback('tm-ach-feedback', false, err?.message || 'Gagal menyimpan pencapaian.');
        } finally {
            btn.disabled = false;
        }
    });

    document.getElementById('tm-save-status-btn')?.addEventListener('click', async () => {
        if (teamData?.status === 'completed') return;
        const selected = document.querySelector('input[name="tm-recruitment-status"]:checked')?.value;
        if (!selected || selected === teamData?.status) return;

        const executeStatusUpdate = async () => {
            const btn = document.getElementById('tm-save-status-btn');
            if (btn) btn.disabled = true;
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
                throw err;
            } finally {
                if (btn) btn.disabled = teamData?.status === 'completed';
            }
        };

        if (selected === 'completed') {
            openConfirmModal({
                title: 'Tandai Tim Sebagai Completed?',
                desc: 'Status Completed bersifat FINAL dan tidak dapat dibatalkan. Setelah Completed, seluruh pengeditan tim, anggota, posisi, dan rekrutmen akan dikunci permanen (kecuali pencatatan Hasil Kompetisi dan Delete Team).',
                confirmLabel: 'Ya, Jadikan Completed',
                isDanger: true,
                onConfirm: executeStatusUpdate,
            });
            return;
        }

        await executeStatusUpdate().catch(() => {});
    });

    document.getElementById('tm-delete-team-btn')?.addEventListener('click', () => {
        openConfirmModal({
            title: 'Hapus Tim Secara Permanen?',
            desc: `Tim "${teamData?.name || ''}" beserta seluruh data anggota, posisi, lamaran, dan pencapaian kompetisi akan dihapus permanen dan tidak dapat dikembalikan.`,
            confirmLabel: 'Ya, Hapus Tim',
            isDanger: true,
            onConfirm: async () => {
                const { error } = await supabase.rpc('delete_team', { p_team_id: teamId });
                if (error) throw error;
                window.location.replace('../Dashboard/Dashboard.html');
            },
        });
    });
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initTeamManagement);
    } else {
        initTeamManagement();
    }
}
