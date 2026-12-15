/**
 * exploreTeams.js
 * Menangani pencarian & filter daftar tim (ExploreTeams.html)
 * serta tampilan detail tim (TeamDetail.html) berbasis data aktual Supabase.
 */

import { supabase } from './supabase.js';
import { initLogoutButtons } from './logoutModal.js';
import { initMobileBottomNav } from './mobileBottomNav.js';

const LOGIN_PAGE_URL = '../Auth/Login.html';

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

    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Baru saja';
    if (diffMins < 60) return `${diffMins} menit lalu`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} jam lalu`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return `${diffDays} hari lalu`;
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateId(isoStr) {
    if (!isoStr) return 'Tidak ditentukan';
    const date = new Date(isoStr);
    if (Number.isNaN(date.getTime())) return 'Tidak ditentukan';
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function buildInitials(firstName, lastName) {
    const f = String(firstName || '').trim();
    const l = String(lastName || '').trim();
    if (f && l) return `${f[0]}${l[0]}`.toUpperCase();
    if (f) return f.slice(0, 2).toUpperCase();
    return '?';
}

function initMobileNav() {
    const toggleBtn = document.getElementById('nav-toggle');
    const mobileNav = document.getElementById('mobile-nav');
    if (!toggleBtn || !mobileNav) return;

    const setOpen = (open) => {
        mobileNav.classList.toggle('is-open', open);
        mobileNav.setAttribute('aria-hidden', String(!open));
        toggleBtn.setAttribute('aria-expanded', String(open));
    };

    toggleBtn.addEventListener('click', () => setOpen(!mobileNav.classList.contains('is-open')));
    mobileNav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
}

async function fetchCapacitiesMap(teamIds) {
    const map = new Map();
    if (!Array.isArray(teamIds) || teamIds.length === 0) return map;

    const { data, error } = await supabase.rpc('get_team_position_capacities', {
        p_team_ids: teamIds,
    });
    if (error) {
        console.error('[TeamLab Explore] Gagal memuat kapasitas posisi:', error);
        return map;
    }

    (data || []).forEach((row) => {
        map.set(Number(row.position_id), {
            required: Number(row.required_members),
            filled: Number(row.filled_slots),
            remaining: Number(row.remaining_slots),
        });
    });
    return map;
}

function enrichTeamWithCapacities(team, capMap) {
    const positions = (team.team_positions || []).map((pos) => {
        const cap = capMap.get(Number(pos.id)) || {
            required: Number(pos.required_members) || 1,
            filled: 0,
            remaining: Number(pos.required_members) || 1,
        };
        const skills = (pos.position_skills || [])
            .map((ps) => ps.skills)
            .filter(Boolean);

        return {
            ...pos,
            required_members: cap.required,
            filled_slots: cap.filled,
            remaining_slots: cap.remaining,
            skills,
        };
    });

    const totalRequired = positions.reduce((acc, p) => acc + p.required_members, 0);
    const totalFilled = positions.reduce((acc, p) => acc + p.filled_slots, 0);

    // +1 untuk ketua tim (is_leader = true) yang selalu aktif
    const currentMembers = 1 + totalFilled;
    const maxCapacity = 1 + totalRequired;

    return {
        ...team,
        positions,
        openPositions: positions.filter((p) => p.remaining_slots > 0),
        currentMembers,
        maxCapacity,
    };
}

/* ==========================================================================
   EXPLORE TEAMS PAGE
   ========================================================================== */
function renderExploreCards(teams) {
    const grid = document.getElementById('teams-grid');
    const feedback = document.getElementById('explore-feedback');
    const countEl = document.getElementById('explore-teams-count');
    if (!grid) return;

    grid.innerHTML = '';

    if (countEl) {
        countEl.textContent = `${teams.length} tim ditemukan`;
        countEl.hidden = false;
    }

    if (teams.length === 0) {
        if (feedback) {
            feedback.textContent = 'Belum ada tim yang sesuai dengan pencarian atau filter Anda.';
            feedback.hidden = false;
        }
        return;
    }

    if (feedback) feedback.hidden = true;

    teams.forEach((team) => {
        const university = team.profiles?.university || 'Kampus Indonesia';
        const openRoles = team.openPositions;
        const uniqueSkills = [];
        const seenSkillIds = new Set();
        openRoles.forEach((p) => {
            p.skills.forEach((s) => {
                if (!seenSkillIds.has(s.id)) {
                    seenSkillIds.add(s.id);
                    uniqueSkills.push(s.name);
                }
            });
        });

        const rolesHtml = openRoles.map((r) => `<span class="role-chip">${escapeHtml(r.role_name)}</span>`).join('');
        const visibleSkills = uniqueSkills.slice(0, 3);
        const skillsHtml = visibleSkills.map((name) => `<span class="skill-chip">${escapeHtml(name)}</span>`).join('')
            + (uniqueSkills.length > 3 ? '<span class="skill-chip">...</span>' : '');
        const lookingForHtml = openRoles.length > 0
            ? `
            <div class="card-looking-for">
                <span class="looking-label">Looking for:</span>
                <div class="chip-row role-row">${rolesHtml}</div>
                ${skillsHtml ? `<div class="chip-row skill-row">${skillsHtml}</div>` : ''}
            </div>`
            : '';

        let deadlineBadgeHtml = '';
        if (team.application_deadline) {
            const now = new Date();
            const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const todayDate = new Date(`${todayIso}T00:00:00`);
            const appDate = new Date(`${team.application_deadline}T00:00:00`);
            const diffDays = Math.round((appDate - todayDate) / (1000 * 60 * 60 * 24));
            if (diffDays < 0) {
                deadlineBadgeHtml = '<span class="meta-pill is-closed">Closed</span>';
            } else if (diffDays <= 3) {
                deadlineBadgeHtml = `
                    <span class="meta-pill is-closing-soon">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path>
                            <line x1="12" y1="9" x2="12" y2="13"></line>
                            <line x1="12" y1="17" x2="12.01" y2="17"></line>
                        </svg>
                        Closing Soon
                    </span>`;
            }
        }

        const card = document.createElement('a');
        card.className = 'team-card';
        card.href = `TeamDetail.html?id=${encodeURIComponent(team.id)}`;
        card.innerHTML = `
            <div class="card-top">
                <div class="card-meta-left">
                    <span class="meta-pill">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                            <circle cx="12" cy="10" r="3"></circle>
                        </svg>
                        ${escapeHtml(university)}
                    </span>
                    <span class="meta-pill">${escapeHtml(team.competition_category)}</span>
                    ${team.same_institution_only ? '<span class="meta-pill" style="background:#FEF3C7;color:#92400E;border-color:#FDE68A;">Khusus 1 Instansi</span>' : ''}
                    ${deadlineBadgeHtml}
                </div>
                <span class="card-posted">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    ${escapeHtml(formatRelativeTime(team.created_at))}
                </span>
            </div>
            <h2 class="card-title">${escapeHtml(team.competition_name)}</h2>
            <p class="card-desc">${escapeHtml(team.description)}</p>
            ${lookingForHtml}
            <div class="card-footer">
                <span class="card-members">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                        <circle cx="9" cy="7" r="4"></circle>
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                        <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                    </svg>
                    ${team.currentMembers}/${team.maxCapacity} members
                </span>
                <span class="card-arrow" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                        <polyline points="12 5 19 12 12 19"></polyline>
                    </svg>
                </span>
            </div>
        `;
        grid.appendChild(card);
    });
}

async function initExploreTeamsPage() {
    const guard = document.getElementById('auth-guard-status');
    const app = document.getElementById('explore-teams-app');
    const feedback = document.getElementById('explore-feedback');
    if (!app) return;

    const [teamsRes, skillsRes] = await Promise.all([
        supabase
            .from('teams')
            .select(`
                id, name, description, competition_name, competition_category,
                registration_link, resource_link, deadline, competition_deadline, application_deadline, status, same_institution_only, created_at,
                profiles:created_by ( id, first_name, last_name, university, study_program ),
                team_positions (
                    id, role_name, description, required_members,
                    position_skills ( skills ( id, name, category ) )
                )
            `)
            .eq('status', 'open')
            .is('recruitment_finalized_at', null)
            .order('created_at', { ascending: false }),
        supabase
            .from('skills')
            .select('id, name')
            .eq('is_active', true)
            .order('name', { ascending: true }),
    ]);

    const { data: teamsData, error } = teamsRes;

    if (guard) guard.hidden = true;
    app.hidden = false;

    if (error) {
        if (feedback) {
            feedback.textContent = 'Gagal memuat daftar tim. Silakan muat ulang halaman.';
            feedback.hidden = false;
        }
        console.error('[TeamLab Explore] Error:', error);
        return;
    }

    const teamIds = (teamsData || []).map((t) => t.id);
    const capMap = await fetchCapacitiesMap(teamIds);
    const uniqueTeamsMap = new Map();
    (teamsData || []).forEach((t) => {
        if (!uniqueTeamsMap.has(t.id)) {
            uniqueTeamsMap.set(t.id, enrichTeamWithCapacities(t, capMap));
        }
    });
    const allTeams = [...uniqueTeamsMap.values()];

    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todayDate = new Date(`${todayIso}T00:00:00`);
    const getDeadlineDiffDays = (team) => {
        if (!team.application_deadline) return null;
        return Math.round((new Date(`${team.application_deadline}T00:00:00`) - todayDate) / (1000 * 60 * 60 * 24));
    };

    const appliedState = {
        categories: new Set(),
        skills: new Set(),
        roles: new Set(),
        universities: new Set(),
        availableOnly: false,
        deadline: 'all',
        query: '',
    };

    const draftState = {
        categories: new Set(),
        skills: new Set(),
        roles: new Set(),
        universities: new Set(),
        availableOnly: false,
        deadline: 'all',
    };

    const floatingBtn = document.getElementById('filter-floating-btn');
    const floatingLabel = document.getElementById('filter-floating-label');
    const filterModal = document.getElementById('filter-modal');
    const backdropEl = document.getElementById('filter-backdrop');
    const closeBtn = document.getElementById('filter-close-btn');
    const modalApplyBtn = document.getElementById('filter-modal-apply');
    const modalResetBtn = document.getElementById('filter-modal-reset');
    const activeFiltersBar = document.getElementById('active-filters-bar');

    const getStateCount = (st) => (
        st.categories.size
        + st.skills.size
        + st.roles.size
        + st.universities.size
        + (st.availableOnly ? 1 : 0)
        + (st.deadline !== 'all' ? 1 : 0)
    );

    const filterTeamsByState = (st) => {
        const q = appliedState.query.trim().toLowerCase();
        return allTeams.filter((team) => {
            if (st.categories.size > 0 && !st.categories.has(team.competition_category)) return false;
            if (st.universities.size > 0 && !st.universities.has(team.profiles?.university || '')) return false;
            if (st.availableOnly && team.openPositions.length === 0) return false;
            if (st.deadline !== 'all') {
                const diff = getDeadlineDiffDays(team);
                if (st.deadline === 'open' && (diff === null || diff < 0)) return false;
                if (st.deadline === 'closing_soon' && (diff === null || diff < 0 || diff > 3)) return false;
                if (st.deadline === 'closed' && (diff === null || diff >= 0)) return false;
            }
            if (st.roles.size > 0) {
                const teamRoles = new Set(team.positions.map((p) => p.role_name));
                if (![...st.roles].some((r) => teamRoles.has(r))) return false;
            }
            if (st.skills.size > 0) {
                const teamSkills = new Set(team.positions.flatMap((p) => p.skills.map((s) => s.name)));
                if (![...st.skills].some((sk) => teamSkills.has(sk))) return false;
            }
            if (!q) return true;
            const roleText = team.positions.map((p) => p.role_name).join(' ');
            const skillText = team.positions.flatMap((p) => p.skills.map((s) => s.name)).join(' ');
            const uniText = team.profiles?.university || '';
            const haystack = `${team.name} ${team.competition_name} ${team.description} ${team.competition_category} ${uniText} ${roleText} ${skillText}`.toLowerCase();
            return haystack.includes(q);
        });
    };

    const syncModalInputsFromDraft = () => {
        filterModal?.querySelectorAll('#filter-category-list input[type="checkbox"]').forEach((cb) => {
            cb.checked = draftState.categories.has(cb.value);
        });
        filterModal?.querySelectorAll('#filter-university-list input[type="checkbox"]').forEach((cb) => {
            cb.checked = draftState.universities.has(cb.value);
        });
        filterModal?.querySelectorAll('#filter-skill-list .filter-skill-chip').forEach((btn) => {
            btn.classList.toggle('is-selected', draftState.skills.has(btn.textContent));
        });
        filterModal?.querySelectorAll('#filter-role-list .filter-skill-chip').forEach((btn) => {
            btn.classList.toggle('is-selected', draftState.roles.has(btn.textContent));
        });
        const availEl = document.getElementById('filter-available-only');
        if (availEl) availEl.checked = draftState.availableOnly;
        filterModal?.querySelectorAll('input[name="deadline-filter"]').forEach((r) => {
            r.checked = r.value === draftState.deadline;
        });

        if (modalApplyBtn) {
            const previewCount = filterTeamsByState(draftState).length;
            modalApplyBtn.textContent = `Apply Filters (${previewCount})`;
        }
    };

    const copyState = (from, to) => {
        to.categories = new Set(from.categories);
        to.skills = new Set(from.skills);
        to.roles = new Set(from.roles);
        to.universities = new Set(from.universities);
        to.availableOnly = from.availableOnly;
        to.deadline = from.deadline;
    };

    let skillsQuery = '';
    let skillsExpanded = false;
    let rolesQuery = '';
    let rolesExpanded = false;

    const setModalOpen = (open) => {
        if (!filterModal) return;
        if (open) {
            skillsQuery = '';
            skillsExpanded = false;
            rolesQuery = '';
            rolesExpanded = false;
            const skInput = document.getElementById('filter-skill-search');
            const rlInput = document.getElementById('filter-role-search');
            if (skInput) skInput.value = '';
            if (rlInput) rlInput.value = '';
            copyState(appliedState, draftState);
            renderSkillsAndRoles();
            syncModalInputsFromDraft();
        }
        filterModal.hidden = !open;
        if (backdropEl) backdropEl.hidden = !open;
        if (floatingBtn) floatingBtn.setAttribute('aria-expanded', String(open));
        document.documentElement.style.overflow = open ? 'hidden' : '';
        document.body.style.overflow = open ? 'hidden' : '';
    };

    floatingBtn?.addEventListener('click', () => setModalOpen(filterModal?.hidden !== false));
    closeBtn?.addEventListener('click', () => setModalOpen(false));
    backdropEl?.addEventListener('click', () => setModalOpen(false));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && filterModal && !filterModal.hidden) setModalOpen(false);
    });

    const resetAllFilters = () => {
        appliedState.categories.clear();
        appliedState.skills.clear();
        appliedState.roles.clear();
        appliedState.universities.clear();
        appliedState.availableOnly = false;
        appliedState.deadline = 'all';
        appliedState.query = '';

        const searchEl = document.getElementById('explore-search');
        if (searchEl) searchEl.value = '';
        copyState(appliedState, draftState);
        syncModalInputsFromDraft();
        applyFilters();
    };

    const renderActiveChips = () => {
        if (!activeFiltersBar) return;
        const chips = [];
        const addChip = (label, onRemove) => chips.push({ label, onRemove });

        appliedState.categories.forEach((c) => addChip(c, () => {
            appliedState.categories.delete(c);
            applyFilters();
        }));
        appliedState.skills.forEach((s) => addChip(s, () => {
            appliedState.skills.delete(s);
            applyFilters();
        }));
        appliedState.roles.forEach((r) => addChip(r, () => {
            appliedState.roles.delete(r);
            applyFilters();
        }));
        appliedState.universities.forEach((u) => addChip(u, () => {
            appliedState.universities.delete(u);
            applyFilters();
        }));
        if (appliedState.availableOnly) {
            addChip('Slot Terbuka', () => {
                appliedState.availableOnly = false;
                applyFilters();
            });
        }
        if (appliedState.deadline !== 'all') {
            const dlLabels = { open: 'Masih Dibuka', closing_soon: 'Segera Ditutup', closed: 'Sudah Ditutup' };
            addChip(`Deadline: ${dlLabels[appliedState.deadline] || appliedState.deadline}`, () => {
                appliedState.deadline = 'all';
                applyFilters();
            });
        }

        activeFiltersBar.innerHTML = '';
        if (chips.length === 0) {
            activeFiltersBar.hidden = true;
            return;
        }

        activeFiltersBar.hidden = false;
        chips.forEach((item) => {
            const span = document.createElement('span');
            span.className = 'active-chip';
            span.textContent = item.label;
            const rm = document.createElement('button');
            rm.type = 'button';
            rm.setAttribute('aria-label', `Hapus filter ${item.label}`);
            rm.textContent = '×';
            rm.addEventListener('click', item.onRemove);
            span.appendChild(rm);
            activeFiltersBar.appendChild(span);
        });

        const clearAll = document.createElement('button');
        clearAll.type = 'button';
        clearAll.className = 'clear-all-btn';
        clearAll.textContent = 'Clear All';
        clearAll.addEventListener('click', resetAllFilters);
        activeFiltersBar.appendChild(clearAll);
    };

    const applyFilters = () => {
        const filtered = filterTeamsByState(appliedState);
        const totalActive = getStateCount(appliedState);
        if (floatingLabel) {
            floatingLabel.textContent = totalActive > 0 ? `Filters (${totalActive})` : 'Filters';
        }

        renderActiveChips();
        renderExploreCards(filtered);

        if (filtered.length === 0 && feedback) {
            feedback.innerHTML = '<p>Tidak ada tim yang cocok dengan kombinasi filter atau pencarian saat ini.</p><button type="button" class="btn btn-secondary" id="empty-reset-btn">Reset Semua Filter</button>';
            feedback.hidden = false;
            document.getElementById('empty-reset-btn')?.addEventListener('click', resetAllFilters);
        }
    };

    const renderCheckboxGroup = (containerId, groupId, items, targetKey) => {
        const listEl = document.getElementById(containerId);
        const groupEl = document.getElementById(groupId);
        if (!listEl || !groupEl) return;
        if (items.length === 0) {
            groupEl.hidden = true;
            return;
        }
        groupEl.hidden = false;
        listEl.innerHTML = '';
        items.forEach((val) => {
            const label = document.createElement('label');
            label.className = 'filter-cat-option';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.value = val;
            input.addEventListener('change', () => {
                if (input.checked) draftState[targetKey].add(val);
                else draftState[targetKey].delete(val);
                syncModalInputsFromDraft();
            });
            const text = document.createElement('span');
            text.textContent = val;
            label.append(input, text);
            listEl.appendChild(label);
        });
    };

    const renderChipGroup = (containerId, groupId, items, targetKey) => {
        const listEl = document.getElementById(containerId);
        const groupEl = document.getElementById(groupId);
        if (!listEl || !groupEl) return;
        if (items.length === 0) {
            groupEl.hidden = true;
            return;
        }
        groupEl.hidden = false;
        listEl.innerHTML = '';
        items.forEach((val) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'filter-skill-chip';
            btn.textContent = val;
            btn.addEventListener('click', () => {
                if (draftState[targetKey].has(val)) {
                    draftState[targetKey].delete(val);
                } else {
                    draftState[targetKey].add(val);
                }
                syncModalInputsFromDraft();
            });
            listEl.appendChild(btn);
        });
    };

    const categories = [...new Set(allTeams.map((t) => t.competition_category).filter(Boolean))].sort();
    const universities = [...new Set(allTeams.map((t) => t.profiles?.university).filter(Boolean))].sort();
    const roles = [...new Set(allTeams.flatMap((t) => t.positions.map((p) => p.role_name)).filter(Boolean))].sort();
    const teamSkillSet = new Set(allTeams.flatMap((t) => t.positions.flatMap((p) => p.skills.map((s) => s.name))));
    const skills = (skillsRes.data || []).map((s) => s.name).filter((name) => teamSkillSet.has(name));

    const renderSearchableChipGroup = ({ listId, groupId, moreBtnId, items, targetKey, query, expanded, emptyText, onToggleExpand }) => {
        const listEl = document.getElementById(listId);
        const groupEl = document.getElementById(groupId);
        const moreBtn = document.getElementById(moreBtnId);
        if (!listEl || !groupEl) return;
        if (items.length === 0) {
            groupEl.hidden = true;
            return;
        }
        groupEl.hidden = false;
        const q = query.trim().toLowerCase();
        const filteredItems = q ? items.filter((item) => item.toLowerCase().includes(q)) : items;
        const visibleItems = q || expanded ? filteredItems : filteredItems.slice(0, 5);

        listEl.innerHTML = '';
        if (visibleItems.length === 0) {
            const note = document.createElement('p');
            note.className = 'filter-empty-note';
            note.textContent = emptyText;
            listEl.appendChild(note);
        } else {
            visibleItems.forEach((val) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'filter-skill-chip';
                btn.classList.toggle('is-selected', draftState[targetKey].has(val));
                btn.textContent = val;
                btn.addEventListener('click', () => {
                    if (draftState[targetKey].has(val)) {
                        draftState[targetKey].delete(val);
                    } else {
                        draftState[targetKey].add(val);
                    }
                    syncModalInputsFromDraft();
                });
                listEl.appendChild(btn);
            });
        }

        if (moreBtn) {
            if (q || filteredItems.length <= 5) {
                moreBtn.hidden = true;
            } else {
                moreBtn.hidden = false;
                moreBtn.textContent = expanded ? 'Show Less' : `Show More (${filteredItems.length - 5})`;
                moreBtn.onclick = onToggleExpand;
            }
        }
    };

    function renderSkillsAndRoles() {
        renderSearchableChipGroup({
            listId: 'filter-skill-list',
            groupId: 'fg-skills',
            moreBtnId: 'filter-skill-more-btn',
            items: skills,
            targetKey: 'skills',
            query: skillsQuery,
            expanded: skillsExpanded,
            emptyText: 'Skill tidak ditemukan',
            onToggleExpand: () => {
                skillsExpanded = !skillsExpanded;
                renderSkillsAndRoles();
            },
        });
        renderSearchableChipGroup({
            listId: 'filter-role-list',
            groupId: 'fg-roles',
            moreBtnId: 'filter-role-more-btn',
            items: roles,
            targetKey: 'roles',
            query: rolesQuery,
            expanded: rolesExpanded,
            emptyText: 'Role tidak ditemukan',
            onToggleExpand: () => {
                rolesExpanded = !rolesExpanded;
                renderSkillsAndRoles();
            },
        });
    }

    let skillSearchTimer = null;
    document.getElementById('filter-skill-search')?.addEventListener('input', (e) => {
        clearTimeout(skillSearchTimer);
        const val = e.target.value || '';
        skillSearchTimer = setTimeout(() => {
            skillsQuery = val;
            renderSkillsAndRoles();
        }, 150);
    });

    let roleSearchTimer = null;
    document.getElementById('filter-role-search')?.addEventListener('input', (e) => {
        clearTimeout(roleSearchTimer);
        const val = e.target.value || '';
        roleSearchTimer = setTimeout(() => {
            rolesQuery = val;
            renderSkillsAndRoles();
        }, 150);
    });

    renderCheckboxGroup('filter-category-list', 'fg-category', categories, 'categories');
    renderSkillsAndRoles();
    renderCheckboxGroup('filter-university-list', 'fg-university', universities, 'universities');

    document.getElementById('filter-available-only')?.addEventListener('change', (e) => {
        draftState.availableOnly = Boolean(e.target.checked);
        syncModalInputsFromDraft();
    });

    const dlListEl = document.getElementById('filter-deadline-list');
    if (dlListEl) {
        const hasClosedTeam = allTeams.some((t) => {
            const d = getDeadlineDiffDays(t);
            return d !== null && d < 0;
        });
        const dlOptions = [
            { value: 'all', label: 'Semua Deadline' },
            { value: 'open', label: 'Masih Dibuka' },
            { value: 'closing_soon', label: 'Segera Ditutup' },
        ];
        if (hasClosedTeam) dlOptions.push({ value: 'closed', label: 'Sudah Ditutup' });

        dlListEl.innerHTML = '';
        dlOptions.forEach((opt) => {
            const label = document.createElement('label');
            label.className = 'filter-cat-option';
            const input = document.createElement('input');
            input.type = 'radio';
            input.name = 'deadline-filter';
            input.value = opt.value;
            input.checked = opt.value === 'all';
            input.addEventListener('change', () => {
                if (input.checked) {
                    draftState.deadline = opt.value;
                    syncModalInputsFromDraft();
                }
            });
            const text = document.createElement('span');
            text.textContent = opt.label;
            label.append(input, text);
            dlListEl.appendChild(label);
        });
    }

    modalResetBtn?.addEventListener('click', () => {
        draftState.categories.clear();
        draftState.skills.clear();
        draftState.roles.clear();
        draftState.universities.clear();
        draftState.availableOnly = false;
        draftState.deadline = 'all';
        syncModalInputsFromDraft();
    });

    modalApplyBtn?.addEventListener('click', () => {
        copyState(draftState, appliedState);
        applyFilters();
        setModalOpen(false);
    });

    let searchTimer = null;
    document.getElementById('explore-search')?.addEventListener('input', (e) => {
        clearTimeout(searchTimer);
        const val = e.target.value || '';
        searchTimer = setTimeout(() => {
            appliedState.query = val;
            applyFilters();
        }, 220);
    });

    applyFilters();
}

/* ==========================================================================
   TEAM DETAIL PAGE
   ========================================================================== */
async function initTeamDetailPage(sessionUserId) {
    const guard = document.getElementById('auth-guard-status');
    const errBox = document.getElementById('detail-error');
    const app = document.getElementById('team-detail-app');
    if (!app) return;

    const params = new URLSearchParams(window.location.search);
    const teamIdParam = Number(params.get('id'));
    if (!Number.isInteger(teamIdParam) || teamIdParam <= 0) {
        if (guard) guard.hidden = true;
        if (errBox) {
            errBox.textContent = 'ID tim tidak valid atau tidak ditemukan.';
            errBox.hidden = false;
        }
        return;
    }

    const { data: teamData, error } = await supabase
        .from('teams')
        .select(`
            id, created_by, name, description, competition_name, competition_category,
            registration_link, resource_link, deadline, competition_deadline, application_deadline, status, created_at,
            profiles:created_by ( id, first_name, last_name, university, study_program, primary_role ),
            team_goals ( id, goal_text, sort_order ),
            team_positions (
                id, role_name, description, required_members,
                position_skills ( skills ( id, name, category ) )
            )
        `)
        .eq('id', teamIdParam)
        .maybeSingle();

    if (guard) guard.hidden = true;

    if (error || !teamData) {
        if (errBox) {
            errBox.textContent = error
                ? 'Gagal memuat detail tim. Silakan muat ulang halaman.'
                : 'Tim tidak ditemukan atau sudah tidak tersedia.';
            errBox.hidden = false;
        }
        return;
    }

    const capMap = await fetchCapacitiesMap([teamData.id]);
    const team = enrichTeamWithCapacities(teamData, capMap);
    const university = team.profiles?.university || 'Kampus Indonesia';

    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const isDeadlinePassed = Boolean(team.application_deadline && todayIso > team.application_deadline);
    const isFull = team.openPositions.length === 0 || team.currentMembers >= team.maxCapacity;
    const isClosed = team.status !== 'open' || isDeadlinePassed || isFull;
    const isLeader = sessionUserId && team.created_by === sessionUserId;

    // A. Team Header
    document.title = `${team.competition_name} - TeamLab`;
    document.getElementById('detail-category').textContent = team.competition_category;
    const memberBadgeText = document.getElementById('detail-member-badge-text');
    if (memberBadgeText) memberBadgeText.textContent = `${team.currentMembers}/${team.maxCapacity} Members`;

    const statusBadge = document.getElementById('detail-status-badge');
    statusBadge.textContent = isFull ? 'Full' : (isClosed ? 'Closed' : 'Open');
    statusBadge.classList.toggle('is-full', isClosed);

    document.getElementById('detail-comp-title').textContent = team.competition_name;
    document.getElementById('detail-team-name').textContent = team.name;
    document.getElementById('detail-university').textContent = university;
    document.getElementById('detail-posted').textContent = `Diposting ${formatRelativeTime(team.created_at)}`;

    const compLinkBtn = document.getElementById('detail-comp-link');
    if (team.registration_link && compLinkBtn) {
        compLinkBtn.href = team.registration_link;
        compLinkBtn.hidden = false;
    }

    const joinBtn = document.getElementById('join-team-btn');
    const joinNote = document.getElementById('join-team-note');
    if (isLeader) {
        joinBtn.disabled = true;
        joinBtn.textContent = 'Anda Ketua Tim';
    } else if (isDeadlinePassed) {
        joinBtn.disabled = true;
        joinBtn.textContent = 'Rekrutmen Ditutup';
        if (joinNote) {
            joinNote.textContent = 'Batas akhir lamaran (Application Deadline) telah terlewati. Rekrutmen tidak lagi menerima lamaran baru.';
            joinNote.hidden = false;
        }
    } else if (isFull || team.status !== 'open') {
        joinBtn.disabled = true;
        joinBtn.textContent = isFull ? 'Tim Sudah Penuh' : 'Rekrutmen Ditutup';
    } else {
        joinBtn.addEventListener('click', () => {
            if (typeof window.__openTeamApplyModal === 'function') {
                window.__openTeamApplyModal(team.openPositions[0]?.id);
            }
        });
    }

    // B. About This Project
    document.getElementById('detail-description').textContent = team.description;

    // C. Team Goals
    const goals = (team.team_goals || []).slice().sort((a, b) => a.sort_order - b.sort_order);
    if (goals.length > 0) {
        const goalsCard = document.getElementById('detail-goals-card');
        const goalsList = document.getElementById('detail-goals-list');
        goalsList.innerHTML = goals.map((g) => `
            <li class="goal-item">
                <svg class="goal-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                    <polyline points="22 4 12 14.01 9 11.01"></polyline>
                </svg>
                <span>${escapeHtml(g.goal_text)}</span>
            </li>
        `).join('');
        goalsCard.hidden = false;
    }

    // D. Open Roles (semua posisi dari create team beserta status slot)
    document.getElementById('detail-open-roles-count').textContent = `${team.openPositions.length} Posisi Terbuka`;
    const rolesContainer = document.getElementById('detail-open-roles');
    if (team.positions.length === 0) {
        rolesContainer.innerHTML = '<p class="helper-note">Belum ada posisi yang ditambahkan.</p>';
    } else {
        rolesContainer.innerHTML = team.positions.map((pos) => {
            const isRoleFull = pos.remaining_slots <= 0;
            return `
                <div class="open-role-card${isRoleFull ? ' is-filled' : ''}">
                    <div class="open-role-top">
                        <strong>${escapeHtml(pos.role_name)}</strong>
                        <span class="slot-pill${isRoleFull ? ' is-full' : ''}">
                            ${pos.filled_slots}/${pos.required_members} anggota • ${isRoleFull ? 'Penuh' : `Sisa ${pos.remaining_slots} slot`}
                        </span>
                    </div>
                    ${pos.description ? `<p class="open-role-desc">${escapeHtml(pos.description)}</p>` : ''}
                    <div class="skill-chips">
                        ${pos.skills.map((s) => `<span class="skill-chip">${escapeHtml(s.name)}</span>`).join('')}
                    </div>
                    ${(!isLeader && !isClosed && !isRoleFull) ? `<button type="button" class="btn btn-primary btn-apply-role" data-apply-pos-id="${pos.id}" data-apply-pos-name="${escapeHtml(pos.role_name)}">Apply Posisi Ini</button>` : ''}
                </div>
            `;
        }).join('');

        // Wire Apply Modal
        const applyBackdrop = document.getElementById('apply-modal-backdrop');
        const applyModalTitle = document.getElementById('apply-modal-title');
        const applyPositionSelect = document.getElementById('apply-position-select');
        const applyForm = document.getElementById('apply-form');
        const applyMsg = document.getElementById('apply-message');
        const applyCharCounter = document.getElementById('apply-char-counter');
        const applyFeedback = document.getElementById('apply-feedback');
        const applyCloseBtn = document.getElementById('apply-close-btn');
        const applyCancel = document.getElementById('apply-cancel-btn');
        const applySubmit = document.getElementById('apply-submit-btn');
        const applySubmitLabel = applySubmit?.querySelector('span');
        const successToast = document.getElementById('apply-success-toast');
        let isSubmitting = false;
        let toastTimer = null;

        const syncCharAndButton = () => {
            const val = applyMsg?.value || '';
            const trimmedLen = val.trim().length;
            if (applyCharCounter) applyCharCounter.textContent = `${val.length}/200`;
            if (applySubmit && !isSubmitting) {
                applySubmit.disabled = trimmedLen === 0 || !applyPositionSelect?.value;
            }
        };

        const closeApplyModal = () => {
            if (isSubmitting) return;
            if (applyBackdrop) applyBackdrop.hidden = true;
            if (applyMsg) applyMsg.value = '';
            if (applyFeedback) applyFeedback.hidden = true;
            syncCharAndButton();
        };

        const showSuccessToast = () => {
            if (!successToast) return;
            successToast.hidden = false;
            if (toastTimer) window.clearTimeout(toastTimer);
            toastTimer = window.setTimeout(() => {
                successToast.hidden = true;
            }, 5000);
        };

        const openApplyModal = (preferredPositionId = null) => {
            if (!applyBackdrop || !applyPositionSelect) return;
            if (applyModalTitle) {
                applyModalTitle.textContent = `Join ${team.competition_name || team.name}`;
            }
            applyPositionSelect.innerHTML = team.positions.map((p) => {
                const filled = Number(p.filled_slots ?? 0);
                const required = Number(p.required_members ?? 1);
                const isRoleFull = Number(p.remaining_slots ?? (required - filled)) <= 0;
                const label = `${escapeHtml(p.role_name)} (${filled}/${required})${isRoleFull ? ' - Penuh' : ''}`;
                return `<option value="${p.id}"${isRoleFull ? ' disabled' : ''}>${label}</option>`;
            }).join('');
            const defaultPosId = (preferredPositionId && team.openPositions.some((p) => Number(p.id) === Number(preferredPositionId)))
                ? preferredPositionId
                : team.openPositions[0]?.id;
            if (defaultPosId) {
                applyPositionSelect.value = String(defaultPosId);
            }
            if (applyMsg) applyMsg.value = '';
            if (applyFeedback) applyFeedback.hidden = true;
            syncCharAndButton();
            applyBackdrop.hidden = false;
            applyMsg?.focus();
        };

        window.__openTeamApplyModal = openApplyModal;

        rolesContainer.querySelectorAll('[data-apply-pos-id]').forEach((btn) => {
            btn.addEventListener('click', () => {
                openApplyModal(Number(btn.getAttribute('data-apply-pos-id')));
            });
        });

        applyMsg?.addEventListener('input', syncCharAndButton);
        applyPositionSelect?.addEventListener('change', syncCharAndButton);
        applyCloseBtn?.addEventListener('click', closeApplyModal);
        applyCancel?.addEventListener('click', closeApplyModal);
        applyBackdrop?.addEventListener('click', (e) => {
            if (e.target === applyBackdrop) closeApplyModal();
        });

        applyForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const posId = Number(applyPositionSelect?.value);
            const intro = (applyMsg?.value || '').trim();
            if (!posId || !intro || isSubmitting) return;

            isSubmitting = true;
            if (applySubmit) applySubmit.disabled = true;
            if (applySubmitLabel) applySubmitLabel.textContent = 'Sending...';
            if (applyFeedback) applyFeedback.hidden = true;

            try {
                const { data: appId, error: rpcErr } = await supabase.rpc('apply_to_team', {
                    p_team_id: team.id,
                    p_position_id: posId,
                    p_message: intro,
                });
                if (rpcErr) throw rpcErr;

                // Non-blocking email notification via Edge Function
                try {
                    await supabase.functions.invoke('notify-new-application', {
                        body: { application_id: appId },
                    });
                } catch (emailErr) {
                    console.warn('[TeamLab] Email notification skipped/failed:', emailErr);
                }

                isSubmitting = false;
                if (applySubmitLabel) applySubmitLabel.textContent = 'Send Application';
                closeApplyModal();
                showSuccessToast();
            } catch (err) {
                isSubmitting = false;
                if (applySubmitLabel) applySubmitLabel.textContent = 'Send Application';
                syncCharAndButton();
                if (applyFeedback) {
                    applyFeedback.textContent = err?.message || 'Gagal mengirim lamaran.';
                    applyFeedback.className = 'apply-feedback is-error';
                    applyFeedback.hidden = false;
                }
            }
        });
    }

    // E. Competition Resources
    if (team.registration_link) {
        const compItem = document.getElementById('resource-comp-link-item');
        const compBtn = document.getElementById('resource-comp-link-btn');
        if (compItem && compBtn) {
            compBtn.href = team.registration_link;
            compItem.hidden = false;
        }
    }
    if (team.resource_link) {
        const guideItem = document.getElementById('resource-guidebook-item');
        const guideBtn = document.getElementById('open-guidebook-btn');
        if (guideItem && guideBtn) {
            guideBtn.href = team.resource_link;
            guideItem.hidden = false;
        }
    }

    // F. Current Team (Leader from profiles + accurate count from RPC)
    document.getElementById('detail-member-count-pill').textContent = `${team.currentMembers}/${team.maxCapacity} Anggota`;
    const leaderName = `${team.profiles?.first_name || ''} ${team.profiles?.last_name || ''}`.trim() || 'Ketua Tim';
    const leaderSub = [team.profiles?.primary_role, team.profiles?.study_program, team.profiles?.university].filter(Boolean).join(' • ') || 'Mahasiswa';
    const extraMembersCount = Math.max(0, team.currentMembers - 1);
    document.getElementById('detail-leader-card').innerHTML = `
        <div class="member-item">
            <div class="avatar-circle">${escapeHtml(buildInitials(team.profiles?.first_name, team.profiles?.last_name))}</div>
            <div class="member-info">
                <div class="member-name-row">
                    <strong>${escapeHtml(leaderName)}</strong>
                    <span class="role-badge is-leader">Team Leader</span>
                </div>
                <span class="member-sub">${escapeHtml(leaderSub)}</span>
            </div>
        </div>
        ${extraMembersCount > 0 ? `<p class="member-note">+ ${extraMembersCount} anggota aktif lainnya telah bergabung (identitas anggota dilindungi kebijakan privasi tim).</p>` : ''}
    `;

    // G. Quick Info
    document.getElementById('qi-team-size').textContent = `${team.currentMembers}/${team.maxCapacity} Terisi`;
    document.getElementById('qi-joined').textContent = `${team.currentMembers} Orang`;
    document.getElementById('qi-category').textContent = team.competition_category;
    document.getElementById('qi-university').textContent = university;
    const qiStatus = document.getElementById('qi-status');
    if (qiStatus) {
        qiStatus.textContent = isClosed ? 'Closed' : 'Open';
        qiStatus.classList.toggle('is-open', !isClosed);
        qiStatus.classList.toggle('is-closed', isClosed);
    }

    // H. Deadline Information (dipisahkan secara visual)
    const compDlText = formatDateId(team.competition_deadline || team.deadline);
    const appDlText = formatDateId(team.application_deadline);
    document.getElementById('dl-comp-date').textContent = compDlText;
    document.getElementById('dl-app-date').textContent = appDlText;

    const appBadge = document.getElementById('dl-app-badge');
    const appNote = document.getElementById('dl-app-note');
    if (appBadge) {
        if (!team.application_deadline) {
            appBadge.textContent = 'Belum ditentukan';
            appBadge.classList.remove('is-active');
        } else if (isDeadlinePassed) {
            appBadge.textContent = 'Lamaran Ditutup';
            appBadge.classList.remove('is-active');
            if (appNote) appNote.textContent = 'Batas waktu pengajuan lamaran telah berakhir.';
        } else {
            const todayDate = new Date(`${todayIso}T00:00:00`);
            const appDate = new Date(`${team.application_deadline}T00:00:00`);
            const diffDays = Math.round((appDate - todayDate) / (1000 * 60 * 60 * 24));
            appBadge.textContent = diffDays === 0 ? 'Hari Terakhir' : `Sisa ${diffDays} hari`;
            appBadge.classList.add('is-active');
        }
    }

    app.hidden = false;
}

async function init() {
    initMobileNav();
    initMobileBottomNav();
    initLogoutButtons(supabase);
    const guardText = document.getElementById('auth-guard-text');

    try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data?.session?.user) {
            if (guardText) guardText.textContent = 'Sesi login tidak ditemukan. Mengalihkan ke halaman Login...';
            window.location.replace(LOGIN_PAGE_URL);
            return;
        }

        if (document.getElementById('explore-teams-app')) {
            await initExploreTeamsPage();
        } else if (document.getElementById('team-detail-app')) {
            await initTeamDetailPage(data.session.user.id);
        }
    } catch (err) {
        if (guardText) guardText.textContent = 'Gagal memuat data. Silakan muat ulang halaman.';
        console.error('[TeamLab Explore] Unexpected error:', err);
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}
