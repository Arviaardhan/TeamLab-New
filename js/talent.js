/**
 * talent.js
 * Halaman Explore Talent Mahasiswa TeamLab:
 * - Memuat profil mahasiswa dan skill dari Supabase.
 * - Search nama/skill, filter jurusan, universitas, skill, reset filter, dan Load More.
 * - Integrasi View Profile dan Invite to Team via RPC invite_candidate().
 */

import { supabase } from './supabase.js';
import { initMobileBottomNav } from './mobileBottomNav.js';

const PAGE_SIZE = 12;
const INITIAL_DROPDOWN_LIMIT = 6;

let currentUserId = null;
let currentUserUniversity = '';
let allTalents = [];
let filteredTalents = [];
let visibleCount = PAGE_SIZE;
let leaderOpenTeams = [];
let selectedInvitee = null;
let toastTimer = null;
let searchDebounce = null;

let majorOptions = [];
let institutionOptions = [];
let skillOptions = [];
let selectedMajor = '';
let selectedInstitution = '';
let selectedSkills = new Set();
let draftSkills = new Set();

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const AVATAR_PALETTES = [
    { bg: '#CCFBF1', color: '#0F766E' },
    { bg: '#E0F2FE', color: '#0369A1' },
    { bg: '#DCFCE7', color: '#15803D' },
    { bg: '#EDE9FE', color: '#6D28D9' },
    { bg: '#FEF3C7', color: '#B45309' },
    { bg: '#FFE4E6', color: '#BE123C' },
];

export function getTalentInitial(profile) {
    const raw = (
        profile?.username
        || profile?.fullName
        || `${profile?.first_name || ''} ${profile?.last_name || ''}`
    ).trim();
    if (!raw) return '?';
    return raw.charAt(0).toUpperCase();
}

function getAvatarPalette(seedStr) {
    const str = String(seedStr || '?');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

export function renderTalentAvatar(profile) {
    const initial = getTalentInitial(profile);
    const seed = profile?.fullName || profile?.first_name || initial;
    const palette = getAvatarPalette(seed);
    const photoUrl = profile?.photo_url || null;
    const styleAttr = `background:${palette.bg};color:${palette.color};`;

    if (photoUrl) {
        return `<div class="talent-avatar" style="${styleAttr}" data-initial="${escapeHtml(initial)}"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(profile?.fullName || 'Mahasiswa')}" onerror="this.parentElement.textContent=this.parentElement.dataset.initial"></div>`;
    }
    return `<div class="talent-avatar" style="${styleAttr}" aria-hidden="true">${escapeHtml(initial)}</div>`;
}

function showToast(isSuccess, msg) {
    const el = document.getElementById('talent-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `talent-toast ${isSuccess ? 'is-success' : 'is-error'}`;
    el.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        el.hidden = true;
    }, 4500);
}

function closeAllDropdowns(exceptRoot = null) {
    document.querySelectorAll('.sdd.is-open').forEach((dd) => {
        if (dd === exceptRoot) return;
        dd.classList.remove('is-open');
        dd.querySelector('.sdd-trigger')?.setAttribute('aria-expanded', 'false');
        const panel = dd.querySelector('.sdd-panel');
        if (panel) panel.hidden = true;
    });
}

function updateDropdownTrigger(rootEl, labelText, hasValue) {
    if (!rootEl) return;
    const labelEl = rootEl.querySelector('.sdd-trigger-label');
    if (labelEl) labelEl.textContent = labelText;
    rootEl.classList.toggle('has-value', Boolean(hasValue));
}

function renderSelectedSkillChips() {
    const wrap = document.getElementById('selected-skills-chips');
    const ddSkill = document.getElementById('dd-skill');
    const count = selectedSkills.size;

    updateDropdownTrigger(
        ddSkill,
        count > 0 ? `Skill (${count} dipilih)` : 'Semua Skill',
        count > 0,
    );

    if (!wrap) return;
    if (count === 0) {
        wrap.innerHTML = '';
        wrap.hidden = true;
        return;
    }

    wrap.hidden = false;
    wrap.innerHTML = [...selectedSkills].map((skill) => `
        <span class="selected-skill-chip">
            <span>${escapeHtml(skill)}</span>
            <button type="button" data-remove-skill="${escapeHtml(skill)}" aria-label="Hapus skill ${escapeHtml(skill)}">&times;</button>
        </span>
    `).join('');

    wrap.querySelectorAll('[data-remove-skill]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const sk = btn.getAttribute('data-remove-skill');
            selectedSkills.delete(sk);
            draftSkills.delete(sk);
            renderSelectedSkillChips();
            applyFilters();
        });
    });
}

function initSingleSearchableDropdown({ rootId, allLabel, getOptions, getValue, onSelect }) {
    const root = document.getElementById(rootId);
    if (!root) return;
    const trigger = root.querySelector('.sdd-trigger');
    const panel = root.querySelector('.sdd-panel');
    const searchInput = root.querySelector('.sdd-search');
    const listEl = root.querySelector('.sdd-list');

    const renderList = () => {
        const q = (searchInput?.value || '').trim().toLowerCase();
        const opts = getOptions();
        const currentVal = getValue();
        const matched = q ? opts.filter((o) => o.toLowerCase().includes(q)) : opts;
        const shown = q ? matched : matched.slice(0, INITIAL_DROPDOWN_LIMIT);

        listEl.innerHTML = '';

        if (!q || allLabel.toLowerCase().includes(q)) {
            const allBtn = document.createElement('button');
            allBtn.type = 'button';
            allBtn.className = `sdd-option${!currentVal ? ' is-selected' : ''}`;
            allBtn.textContent = allLabel;
            allBtn.addEventListener('click', () => {
                onSelect('');
                updateDropdownTrigger(root, allLabel, false);
                closeAllDropdowns();
                applyFilters();
            });
            listEl.appendChild(allBtn);
        }

        if (shown.length === 0 && q) {
            const empty = document.createElement('div');
            empty.className = 'sdd-empty';
            empty.textContent = 'Pilihan tidak ditemukan.';
            listEl.appendChild(empty);
            return;
        }

        shown.forEach((opt) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `sdd-option${currentVal === opt ? ' is-selected' : ''}`;
            btn.textContent = opt;
            btn.addEventListener('click', () => {
                onSelect(opt);
                updateDropdownTrigger(root, opt, true);
                closeAllDropdowns();
                applyFilters();
            });
            listEl.appendChild(btn);
        });

        if (!q && matched.length > INITIAL_DROPDOWN_LIMIT) {
            const hint = document.createElement('div');
            hint.className = 'sdd-hint';
            hint.textContent = `Menampilkan ${INITIAL_DROPDOWN_LIMIT} dari ${matched.length} pilihan. Ketik untuk mencari lainnya.`;
            listEl.appendChild(hint);
        }
    };

    trigger?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !root.classList.contains('is-open');
        closeAllDropdowns(willOpen ? root : null);
        if (willOpen) {
            root.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            if (panel) panel.hidden = false;
            if (searchInput) searchInput.value = '';
            renderList();
            searchInput?.focus();
        } else {
            closeAllDropdowns();
        }
    });

    searchInput?.addEventListener('input', renderList);
}

function initSkillMultiDropdown() {
    const root = document.getElementById('dd-skill');
    if (!root) return;
    const trigger = root.querySelector('.sdd-trigger');
    const panel = root.querySelector('.sdd-panel');
    const searchInput = root.querySelector('.sdd-search');
    const listEl = root.querySelector('.sdd-list');
    const clearBtn = document.getElementById('sdd-skill-clear');
    const applyBtn = document.getElementById('sdd-skill-apply');

    const renderList = () => {
        const q = (searchInput?.value || '').trim().toLowerCase();
        const matched = q
            ? skillOptions.filter((s) => s.toLowerCase().includes(q))
            : skillOptions;
        const shown = q ? matched : matched.slice(0, INITIAL_DROPDOWN_LIMIT);

        listEl.innerHTML = '';
        if (shown.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'sdd-empty';
            empty.textContent = 'Skill tidak ditemukan.';
            listEl.appendChild(empty);
            return;
        }

        shown.forEach((sk) => {
            const checked = draftSkills.has(sk);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `sdd-option${checked ? ' is-selected' : ''}`;
            btn.innerHTML = `<input type="checkbox"${checked ? ' checked' : ''} tabindex="-1" aria-hidden="true"><span>${escapeHtml(sk)}</span>`;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (draftSkills.has(sk)) draftSkills.delete(sk);
                else draftSkills.add(sk);
                renderList();
            });
            listEl.appendChild(btn);
        });

        if (!q && matched.length > INITIAL_DROPDOWN_LIMIT) {
            const hint = document.createElement('div');
            hint.className = 'sdd-hint';
            hint.textContent = `Menampilkan ${INITIAL_DROPDOWN_LIMIT} dari ${matched.length} skill. Ketik untuk mencari lainnya.`;
            listEl.appendChild(hint);
        }
    };

    panel?.addEventListener('click', (e) => e.stopPropagation());

    trigger?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !root.classList.contains('is-open');
        closeAllDropdowns(willOpen ? root : null);
        if (willOpen) {
            draftSkills = new Set(selectedSkills);
            root.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            if (panel) panel.hidden = false;
            if (searchInput) searchInput.value = '';
            renderList();
            searchInput?.focus();
        } else {
            closeAllDropdowns();
        }
    });

    searchInput?.addEventListener('input', renderList);

    clearBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        draftSkills.clear();
        renderList();
    });

    applyBtn?.addEventListener('click', () => {
        selectedSkills = new Set(draftSkills);
        renderSelectedSkillChips();
        closeAllDropdowns();
        applyFilters();
    });
}

function renderTalentGrid() {
    const grid = document.getElementById('talent-grid');
    const emptyEl = document.getElementById('talent-empty');
    const countPill = document.getElementById('talent-count-pill');
    const loadMoreWrap = document.getElementById('talent-load-more-wrap');

    if (countPill) {
        countPill.textContent = `${filteredTalents.length} Talent Tersedia`;
    }
    if (!grid) return;

    if (filteredTalents.length === 0) {
        grid.innerHTML = '';
        if (emptyEl) emptyEl.hidden = false;
        if (loadMoreWrap) loadMoreWrap.hidden = true;
        return;
    }

    if (emptyEl) emptyEl.hidden = true;
    const slice = filteredTalents.slice(0, visibleCount);
    grid.innerHTML = '';

    slice.forEach((t) => {
        const card = document.createElement('article');
        card.className = 'talent-card';
        const shownSkills = t.skills.slice(0, 4);
        const extraCount = t.skills.length - shownSkills.length;

        card.innerHTML = `
            <div class="talent-card-head">
                ${renderTalentAvatar(t)}
                <div class="talent-identity">
                    <h3 class="talent-name" title="${escapeHtml(t.fullName)}">${escapeHtml(t.fullName)}</h3>
                    ${t.primary_role ? `<span class="talent-role">${escapeHtml(t.primary_role)}</span>` : ''}
                </div>
            </div>
            <div class="talent-meta-list">
                <div class="talent-meta-row">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
                    <span title="${escapeHtml(t.university || '-')}">${escapeHtml(t.university || 'Universitas belum diisi')}</span>
                </div>
                <div class="talent-meta-row">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                    <span title="${escapeHtml(t.study_program || '-')}">${escapeHtml(t.study_program || 'Jurusan belum diisi')}</span>
                </div>
            </div>
            <div class="talent-skills">
                ${shownSkills.length > 0
                    ? shownSkills.map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`).join('')
                        + (extraCount > 0 ? `<span class="skill-tag is-more">+${extraCount}</span>` : '')
                    : '<span class="skill-tag">Belum menambahkan skill</span>'}
            </div>
            <div class="talent-actions">
                <a href="TalentProfile.html?id=${encodeURIComponent(t.id)}" class="btn btn-secondary">View Profile</a>
                <button type="button" class="btn btn-primary" data-invite-btn>Invite to Team</button>
            </div>
        `;

        card.querySelector('[data-invite-btn]')?.addEventListener('click', () => openInviteModal(t));
        grid.appendChild(card);
    });

    if (loadMoreWrap) {
        loadMoreWrap.hidden = visibleCount >= filteredTalents.length;
    }
}

function applyFilters() {
    const query = (document.getElementById('search-talent')?.value || '').trim().toLowerCase();

    filteredTalents = allTalents.filter((t) => {
        if (selectedMajor && t.study_program !== selectedMajor) return false;
        if (selectedInstitution && t.university !== selectedInstitution) return false;
        if (selectedSkills.size > 0 && !t.skills.some((s) => selectedSkills.has(s))) return false;
        if (query) {
            const matchName = t.fullName.toLowerCase().includes(query);
            const matchSkill = t.skills.some((s) => s.toLowerCase().includes(query));
            const matchRole = (t.primary_role || '').toLowerCase().includes(query);
            if (!matchName && !matchSkill && !matchRole) return false;
        }
        return true;
    });

    visibleCount = PAGE_SIZE;
    renderTalentGrid();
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

function openInviteModal(talent) {
    if (!currentUserId) {
        window.location.href = '../Auth/Login.html';
        return;
    }
    selectedInvitee = talent;

    const backdrop = document.getElementById('invite-modal-backdrop');
    const nameEl = document.getElementById('invite-target-name');
    const metaEl = document.getElementById('invite-target-meta');
    const noTeamsEl = document.getElementById('invite-no-teams');
    const formEl = document.getElementById('invite-form');
    const teamSelect = document.getElementById('invite-team-select');
    const feedbackEl = document.getElementById('invite-feedback');
    const msgEl = document.getElementById('invite-message');

    if (nameEl) nameEl.textContent = talent.fullName;
    if (metaEl) metaEl.textContent = `${talent.university || 'Mahasiswa'} • ${talent.study_program || '-'}`;
    if (feedbackEl) feedbackEl.hidden = true;
    if (msgEl) msgEl.value = '';

    if (leaderOpenTeams.length === 0) {
        if (noTeamsEl) noTeamsEl.hidden = false;
        if (formEl) formEl.hidden = true;
    } else {
        if (noTeamsEl) noTeamsEl.hidden = true;
        if (formEl) formEl.hidden = false;
        if (teamSelect) {
            const leaderUni = currentUserUniversity.trim().toLowerCase();
            const talentUni = (talent.university || '').trim().toLowerCase();
            const sameUni = Boolean(leaderUni && talentUni && leaderUni === talentUni);

            teamSelect.innerHTML = leaderOpenTeams.map((tm) => {
                const blocked = Boolean(tm.same_institution_only && !sameUni);
                const label = `${escapeHtml(tm.name)} — ${escapeHtml(tm.competition_name)}${blocked ? ' (Khusus 1 Instansi — Beda Kampus)' : ''}`;
                return `<option value="${tm.id}"${blocked ? ' disabled' : ''}>${label}</option>`;
            }).join('');

            const firstEligible = leaderOpenTeams.find((tm) => !(tm.same_institution_only && !sameUni));
            const submitBtn = document.getElementById('invite-submit-btn');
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
}

function initInviteModal() {
    const backdrop = document.getElementById('invite-modal-backdrop');
    const closeX = document.getElementById('invite-close-x');
    const cancelBtn = document.getElementById('invite-cancel-btn');
    const teamSelect = document.getElementById('invite-team-select');
    const form = document.getElementById('invite-form');
    const submitBtn = document.getElementById('invite-submit-btn');
    const feedbackEl = document.getElementById('invite-feedback');

    const closeModal = () => {
        if (backdrop) backdrop.hidden = true;
        selectedInvitee = null;
    };

    closeX?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);
    backdrop?.addEventListener('click', (e) => {
        if (e.target === backdrop && !submitBtn?.disabled) closeModal();
    });
    teamSelect?.addEventListener('change', syncInvitePositions);

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!selectedInvitee || !submitBtn || submitBtn.disabled) return;

        const pTeamId = Number(document.getElementById('invite-team-select')?.value);
        const posVal = document.getElementById('invite-position-select')?.value;
        const pSuggestedPositionId = posVal ? Number(posVal) : null;
        const pMessage = (document.getElementById('invite-message')?.value || '').trim() || null;

        if (!pTeamId) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Mengirim...';
        if (feedbackEl) feedbackEl.hidden = true;

        try {
            const { error } = await supabase.rpc('invite_candidate', {
                p_team_id: pTeamId,
                p_invitee_id: selectedInvitee.id,
                p_suggested_position_id: pSuggestedPositionId,
                p_message: pMessage,
            });
            if (error) throw error;

            const targetName = selectedInvitee.fullName;
            closeModal();
            showToast(true, `Undangan berhasil dikirim ke ${targetName}!`);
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

async function initTalentPage() {
    initMobileBottomNav();
    initInviteModal();

    const loadingEl = document.getElementById('talent-loading');
    const errorEl = document.getElementById('talent-error');

    try {
        const { data: sessionData } = await supabase.auth.getSession();
        currentUserId = sessionData?.session?.user?.id || null;

        const queries = [
            supabase
                .from('profiles')
                .select('id, first_name, last_name, university, study_program, primary_role, profile_skills ( skills ( id, name ) )')
                .order('first_name', { ascending: true }),
            supabase
                .from('skills')
                .select('id, name')
                .eq('is_active', true)
                .order('name', { ascending: true }),
        ];

        if (currentUserId) {
            queries.push(
                supabase
                    .from('teams')
                    .select('id, name, competition_name, status, recruitment_finalized_at, same_institution_only, team_positions ( id, role_name )')
                    .eq('created_by', currentUserId)
                    .eq('status', 'open')
                    .is('recruitment_finalized_at', null)
                    .order('created_at', { ascending: false }),
            );
        }

        const results = await Promise.all(queries);
        const profilesRes = results[0];
        const skillsRes = results[1];
        const teamsRes = results[2];

        if (profilesRes.error) throw profilesRes.error;

        leaderOpenTeams = teamsRes?.data || [];
        const ownProfile = (profilesRes.data || []).find((p) => p.id === currentUserId);
        currentUserUniversity = ownProfile?.university || '';

        allTalents = (profilesRes.data || [])
            .filter((p) => p.id !== currentUserId)
            .map((p) => {
                const fullName = `${p.first_name || ''} ${p.last_name || ''}`.trim() || 'Mahasiswa';
                const skills = (p.profile_skills || []).map((ps) => ps.skills?.name).filter(Boolean);
                return { ...p, fullName, skills };
            });

        majorOptions = [...new Set(allTalents.map((t) => t.study_program).filter(Boolean))].sort();
        institutionOptions = [...new Set(allTalents.map((t) => t.university).filter(Boolean))].sort();
        skillOptions = (skillsRes.data || []).map((s) => s.name).filter(Boolean);

        initSingleSearchableDropdown({
            rootId: 'dd-major',
            allLabel: 'Semua Jurusan',
            getOptions: () => majorOptions,
            getValue: () => selectedMajor,
            onSelect: (val) => { selectedMajor = val; },
        });
        initSingleSearchableDropdown({
            rootId: 'dd-institution',
            allLabel: 'Semua Universitas',
            getOptions: () => institutionOptions,
            getValue: () => selectedInstitution,
            onSelect: (val) => { selectedInstitution = val; },
        });
        initSkillMultiDropdown();

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.sdd')) closeAllDropdowns();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeAllDropdowns();
        });

        filteredTalents = [...allTalents];
        if (loadingEl) loadingEl.hidden = true;
        renderTalentGrid();
    } catch (err) {
        if (loadingEl) loadingEl.hidden = true;
        if (errorEl) {
            errorEl.textContent = err?.message || 'Gagal memuat daftar talent. Silakan muat ulang halaman.';
            errorEl.hidden = false;
        }
    }

    document.getElementById('search-talent')?.addEventListener('input', () => {
        if (searchDebounce) window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(applyFilters, 180);
    });

    document.getElementById('reset-filter-btn')?.addEventListener('click', () => {
        const searchEl = document.getElementById('search-talent');
        if (searchEl) searchEl.value = '';
        selectedMajor = '';
        selectedInstitution = '';
        selectedSkills.clear();
        draftSkills.clear();
        updateDropdownTrigger(document.getElementById('dd-major'), 'Semua Jurusan', false);
        updateDropdownTrigger(document.getElementById('dd-institution'), 'Semua Universitas', false);
        renderSelectedSkillChips();
        closeAllDropdowns();
        applyFilters();
    });

    document.getElementById('talent-load-more-btn')?.addEventListener('click', () => {
        visibleCount += PAGE_SIZE;
        renderTalentGrid();
    });
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initTalentPage);
    } else {
        initTalentPage();
    }
}
