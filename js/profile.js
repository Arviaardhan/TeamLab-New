/**
 * profile.js
 * Menangani fitur Get Profile TeamLab (mengambil & menampilkan profil pengguna yang sedang login).
 */

import { supabase } from './supabase.js';
import { initLogoutButtons } from './logoutModal.js';
import { initMobileBottomNav } from './mobileBottomNav.js';

const EMPTY_PLACEHOLDER = 'Belum diisi';
const LOGIN_PAGE_URL = 'Login.html';
const PROFILE_COLUMNS =
    'id, first_name, last_name, university, study_program, study_program_id, primary_skill, primary_role, bio, github_url, linkedin_url, portfolio_url, created_at, updated_at';

/**
 * Mengembalikan teks bersih atau placeholder jika nilai null / undefined / kosong.
 * @param {unknown} value
 * @param {string} [fallback=EMPTY_PLACEHOLDER]
 * @returns {string}
 */
export function formatTextValue(value, fallback = EMPTY_PLACEHOLDER) {
    if (value === null || value === undefined) return fallback;
    const trimmed = String(value).trim();
    return trimmed.length > 0 ? trimmed : fallback;
}

/**
 * Membentuk nama lengkap dari first_name dan last_name tanpa menampilkan null/undefined.
 * @param {unknown} firstName
 * @param {unknown} lastName
 * @returns {string}
 */
export function buildFullName(firstName, lastName) {
    const parts = [firstName, lastName]
        .filter((part) => part !== null && part !== undefined)
        .map((part) => String(part).trim())
        .filter((part) => part.length > 0);

    return parts.length > 0 ? parts.join(' ') : EMPTY_PLACEHOLDER;
}

/**
 * Membentuk inisial avatar (maksimal 2 huruf) dari nama pengguna.
 * @param {unknown} firstName
 * @param {unknown} lastName
 * @returns {string}
 */
export function buildInitials(firstName, lastName) {
    const first = formatTextValue(firstName, '');
    const last = formatTextValue(lastName, '');

    if (first && last) {
        return `${first[0]}${last[0]}`.toUpperCase();
    }

    if (first) {
        return first.slice(0, 2).toUpperCase();
    }

    if (last) {
        return last.slice(0, 2).toUpperCase();
    }

    return '?';
}

/**
 * Memvalidasi URL eksternal agar hanya menerima skema http:// atau https://.
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
export function normalizeExternalUrl(rawUrl) {
    const trimmed = formatTextValue(rawUrl, '');
    if (!trimmed) return null;

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Mengambil session pengguna aktif dari Supabase Auth.
 * @returns {Promise<{ session: import('@supabase/supabase-js').Session | null, error: Error | null }>}
 */
export async function getCurrentSession() {
    const { data, error } = await supabase.auth.getSession();
    return {
        session: data?.session ?? null,
        error: error ?? null,
    };
}

/**
 * Mengambil data profil milik satu pengguna berdasarkan auth.users.id.
 * Hanya READ (tidak pernah melakukan INSERT/UPDATE).
 * @param {string} userId
 * @returns {Promise<{ profile: Record<string, unknown> | null, error: Error | null }>}
 */
export async function fetchUserProfile(userId) {
    const { data, error } = await supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', userId)
        .maybeSingle();

    return {
        profile: data ?? null,
        error: error ?? null,
    };
}

/**
 * Mengambil daftar skill pengguna dari relasi public.profile_skills -> public.skills.
 * @param {string} userId
 * @returns {Promise<{ skills: Array<{ id: number, name: string, category: string }>, error: Error | null }>}
 */
export async function fetchUserSkills(userId) {
    const { data, error } = await supabase
        .from('profile_skills')
        .select('skill_id, skills(id, name, category)')
        .eq('profile_id', userId);

    if (error) {
        return { skills: [], error };
    }

    const skills = (Array.isArray(data) ? data : [])
        .map((row) => {
            const skill = Array.isArray(row?.skills) ? row.skills[0] : row?.skills;
            if (!skill || !skill.name) return null;
            return {
                id: skill.id,
                name: String(skill.name).trim(),
                category: formatTextValue(skill.category, ''),
            };
        })
        .filter((skill) => skill !== null && skill.name.length > 0);

    return { skills, error: null };
}

/**
 * Mengatur tampilan banner status halaman profil (loading, error, not-found, atau hidden).
 * @param {'loading' | 'error' | 'not-found' | 'hidden'} mode
 * @param {string} [message='']
 */
function setProfileStatus(mode, message = '') {
    const statusEl = document.getElementById('profile-status');
    const contentEl = document.getElementById('profile-content');
    if (!statusEl) return;

    if (mode === 'hidden') {
        statusEl.hidden = true;
        statusEl.textContent = '';
        if (contentEl) contentEl.hidden = false;
        return;
    }

    if (contentEl) contentEl.hidden = true;

    statusEl.hidden = false;
    statusEl.className = `profile-status status-${mode}`;
    statusEl.setAttribute('role', mode === 'error' ? 'alert' : 'status');
    statusEl.innerHTML = '';

    if (mode === 'loading') {
        const spinner = document.createElement('span');
        spinner.className = 'status-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        statusEl.appendChild(spinner);
    }

    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    statusEl.appendChild(textSpan);
}

/**
 * Mengisi elemen teks profil dan memberi gaya visual halus jika masih kosong.
 * @param {string} elementId
 * @param {unknown} rawValue
 */
function renderTextField(elementId, rawValue) {
    const el = document.getElementById(elementId);
    if (!el) return;

    const text = formatTextValue(rawValue, EMPTY_PLACEHOLDER);
    el.textContent = text;
    el.classList.toggle('is-empty', text === EMPTY_PLACEHOLDER);
}

/**
 * Mengisi tautan portofolio (GitHub / LinkedIn / Portfolio) dengan validasi URL aman.
 * @param {string} linkId
 * @param {string} statusId
 * @param {unknown} rawUrl
 */
function renderPortfolioLink(linkId, statusId, rawUrl) {
    const linkEl = document.getElementById(linkId);
    const statusEl = document.getElementById(statusId);
    if (!linkEl || !statusEl) return;

    const safeUrl = normalizeExternalUrl(rawUrl);

    if (safeUrl) {
        linkEl.setAttribute('href', safeUrl);
        linkEl.setAttribute('target', '_blank');
        linkEl.setAttribute('rel', 'noopener noreferrer');
        linkEl.removeAttribute('aria-disabled');
        linkEl.classList.remove('link-empty');
        statusEl.textContent = '↗';
    } else {
        linkEl.removeAttribute('href');
        linkEl.removeAttribute('target');
        linkEl.removeAttribute('rel');
        linkEl.setAttribute('aria-disabled', 'true');
        linkEl.classList.add('link-empty');
        statusEl.textContent = EMPTY_PLACEHOLDER;
    }
}

/**
 * Merender daftar skill pengguna dari relasi profile_skills + skills.
 * @param {Array<{ id: number, name: string, category: string }>} skills
 * @param {boolean} hasSkillError
 */
function renderSkillsList(skills, hasSkillError) {
    const containerEl = document.getElementById('profile-skills-list');
    if (!containerEl) return;

    containerEl.innerHTML = '';

    if (hasSkillError) {
        const errEl = document.createElement('p');
        errEl.className = 'empty-state';
        errEl.textContent = 'Gagal memuat daftar skill.';
        containerEl.appendChild(errEl);
        return;
    }

    if (!Array.isArray(skills) || skills.length === 0) {
        const emptyEl = document.createElement('p');
        emptyEl.className = 'empty-state';
        emptyEl.textContent = 'Belum ada skill yang ditambahkan.';
        containerEl.appendChild(emptyEl);
        return;
    }

    skills.forEach((skill) => {
        const tagEl = document.createElement('span');
        tagEl.textContent = skill.name;
        if (skill.category) {
            tagEl.title = skill.category;
        }
        containerEl.appendChild(tagEl);
    });
}

/**
 * Menampilkan seluruh data profil & skill hasil query Supabase ke DOM Profile.html.
 * @param {Record<string, unknown>} profile
 * @param {Array<{ id: number, name: string, category: string }>} skills
 * @param {boolean} hasSkillError
 */
function renderProfile(profile, skills, hasSkillError) {
    const avatarEl = document.getElementById('profile-avatar');
    if (avatarEl) {
        avatarEl.textContent = buildInitials(profile.first_name, profile.last_name);
    }

    const fullName = buildFullName(profile.first_name, profile.last_name);
    const fullNameEl = document.getElementById('profile-full-name');
    if (fullNameEl) {
        fullNameEl.textContent = fullName;
    }

    renderTextField('profile-study-program', profile.study_program);
    renderTextField('profile-university', profile.university);
    renderTextField('profile-primary-role', profile.primary_role);
    renderTextField('profile-primary-skill', profile.primary_skill);
    renderTextField('profile-bio', profile.bio);

    renderPortfolioLink('profile-github-link', 'profile-github-status', profile.github_url);
    renderPortfolioLink('profile-linkedin-link', 'profile-linkedin-status', profile.linkedin_url);
    renderPortfolioLink('profile-portfolio-link', 'profile-portfolio-status', profile.portfolio_url);

    renderSkillsList(skills, hasSkillError);
    setProfileStatus('hidden');
}

/**
 * Memuat profil pengguna yang sedang login pada halaman Auth/Profile.html.
 */
export async function loadCurrentUserProfile() {
    const profileContent = document.getElementById('profile-content');
    if (!profileContent) return;

    setProfileStatus('loading', 'Memuat data profil...');

    try {
        const { session, error: sessionError } = await getCurrentSession();

        if (sessionError) {
            setProfileStatus(
                'error',
                'Gagal memeriksa sesi login. Silakan muat ulang halaman atau masuk kembali.'
            );
            console.error('[TeamLab Profile] Gagal memeriksa session:', sessionError);
            return;
        }

        if (!session?.user?.id) {
            setProfileStatus(
                'error',
                'Sesi login tidak ditemukan. Mengalihkan ke halaman Login...'
            );
            window.location.replace(LOGIN_PAGE_URL);
            return;
        }

        const userId = session.user.id;
        currentUserId = userId;

        const [profileResult, skillsResult, officialTeams, masterSkillsRes, studyProgramsRes, achievements] = await Promise.all([
            fetchUserProfile(userId),
            fetchUserSkills(userId),
            fetchUserOfficialTeams(userId),
            supabase.from('skills').select('id, name').eq('is_active', true).order('name', { ascending: true }),
            supabase.from('study_programs').select('id, name').order('name', { ascending: true }),
            fetchUserAchievements(userId),
        ]);

        if (profileResult.error) {
            setProfileStatus(
                'error',
                'Gagal mengambil data profil dari server. Silakan coba muat ulang halaman.'
            );
            console.error('[TeamLab Profile] Gagal mengambil profil:', profileResult.error);
            return;
        }

        if (!profileResult.profile) {
            setProfileStatus(
                'not-found',
                'Data profil tidak ditemukan untuk akun Anda.'
            );
            return;
        }

        if (skillsResult.error) {
            console.error('[TeamLab Profile] Gagal mengambil skill pengguna:', skillsResult.error);
        }

        currentProfileData = profileResult.profile;
        allActiveSkills = masterSkillsRes?.data || [];
        allStudyPrograms = studyProgramsRes?.data || [];
        currentSkillIds = new Set((skillsResult.skills || []).map((s) => Number(s.id)).filter(Boolean));

        renderProfile(
            profileResult.profile,
            skillsResult.skills,
            Boolean(skillsResult.error)
        );
        renderOfficialTeams(officialTeams);
        renderProfileAchievements(achievements);
    } catch (err) {
        setProfileStatus(
            'error',
            'Terjadi gangguan jaringan saat mengambil data profil. Periksa koneksi internet Anda lalu muat ulang halaman.'
        );
        console.error('[TeamLab Profile] Unexpected error saat memuat profil:', err);
    }
}

let currentUserId = null;
let currentProfileData = null;
let currentSkillIds = new Set();
let allActiveSkills = [];
let allStudyPrograms = [];

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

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

async function fetchUserAchievements(userId) {
    const { data, error } = await supabase.rpc('get_profile_achievements', { p_profile_id: userId });
    if (error) return [];
    return data || [];
}

function renderProfileAchievements(achievements) {
    const listEl = document.getElementById('profile-achievements-list');
    const countPill = document.getElementById('profile-ach-count');
    const statWins = document.getElementById('stat-wins');

    const winsCount = achievements.filter((a) => a.achievement_type === 'juara_1').length;
    if (statWins) statWins.textContent = String(winsCount);
    if (countPill) countPill.textContent = `${achievements.length} Prestasi`;
    if (!listEl) return;

    if (achievements.length === 0) {
        listEl.innerHTML = '<p class="empty-state">Belum ada pencapaian kompetisi yang tercatat.</p>';
        return;
    }

    listEl.innerHTML = achievements.map((a) => {
        const label = formatAchievementLabel(a);
        const isWin = a.achievement_type === 'juara_1';
        const dateText = a.competition_date ? ` • ${a.competition_date}` : '';
        const proofHtml = a.proof_url
            ? `<a href="${escapeHtml(a.proof_url)}" target="_blank" rel="noopener noreferrer" class="ext" style="margin-left:8px;">Bukti ↗</a>`
            : '';
        return `
            <div class="team-row">
                <div>
                    <div class="team-row-title">${escapeHtml(a.competition_name)}</div>
                    <div class="team-row-sub">${escapeHtml(a.team_name)} • ${escapeHtml(a.role_name)}${escapeHtml(dateText)}${proofHtml}</div>
                </div>
                <span class="status-pill ${isWin ? 'is-win' : 'is-completed'}">${escapeHtml(label)}</span>
            </div>
        `;
    }).join('');
}

async function fetchUserOfficialTeams(userId) {
    const { data, error } = await supabase
        .from('team_members')
        .select('id, team_id, is_leader, member_status, team_positions ( role_name ), teams ( id, name, competition_name, status )')
        .eq('profile_id', userId)
        .eq('member_status', 'active');
    if (error) return [];
    return (data || []).filter((m) => Boolean(m.teams));
}

function renderOfficialTeams(memberships) {
    const listEl = document.getElementById('profile-teams-list');
    const countPill = document.getElementById('profile-teams-count');
    const statTeams = document.getElementById('stat-teams');

    if (statTeams) statTeams.textContent = String(memberships.length);
    if (countPill) countPill.textContent = `${memberships.length} Tim`;
    if (!listEl) return;

    if (memberships.length === 0) {
        listEl.innerHTML = '<p class="empty-state">Belum ada tim resmi yang diikuti.</p>';
        return;
    }

    listEl.innerHTML = memberships.map((m) => {
        const tm = m.teams;
        const roleText = m.is_leader ? 'Team Leader' : (m.team_positions?.role_name || 'Member');
        const statusCls = tm.status === 'completed' ? 'is-completed' : (tm.status === 'open' ? 'is-active' : 'is-closed');
        const statusLabel = tm.status === 'completed' ? 'Completed' : (tm.status === 'open' ? 'Active' : 'Closed');
        return `
            <a href="../Explore%20Teams/TeamDetail.html?id=${encodeURIComponent(tm.id)}" class="team-row">
                <div>
                    <div class="team-row-title">${escapeHtml(tm.name)}</div>
                    <div class="team-row-sub">${escapeHtml(tm.competition_name)} • ${escapeHtml(roleText)}</div>
                </div>
                <span class="status-pill ${statusCls}">${statusLabel}</span>
            </a>
        `;
    }).join('');
}

function renderEditSkillsPicker(selectedSet) {
    const picker = document.getElementById('ep-skills-picker');
    if (!picker) return;
    picker.innerHTML = '';
    allActiveSkills.forEach((s) => {
        const sid = Number(s.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `skill-pick-btn${selectedSet.has(sid) ? ' is-selected' : ''}`;
        btn.textContent = s.name;
        btn.addEventListener('click', () => {
            if (selectedSet.has(sid)) selectedSet.delete(sid);
            else selectedSet.add(sid);
            btn.classList.toggle('is-selected', selectedSet.has(sid));
        });
        picker.appendChild(btn);
    });
}

function setFieldError(elId, msg) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
}

function initEditProfileModal() {
    const openBtn = document.getElementById('open-edit-profile-btn');
    const backdrop = document.getElementById('edit-profile-backdrop');
    const closeX = document.getElementById('edit-profile-close-x');
    const cancelBtn = document.getElementById('ep-cancel-btn');
    const form = document.getElementById('edit-profile-form');
    const saveBtn = document.getElementById('ep-save-btn');
    const feedbackEl = document.getElementById('ep-feedback');

    const majorDd = document.getElementById('ep-major-dd');
    const majorTrigger = document.getElementById('ep-major-trigger');
    const majorLabel = document.getElementById('ep-major-label');
    const majorPanel = document.getElementById('ep-major-panel');
    const majorSearch = document.getElementById('ep-major-search');
    const majorList = document.getElementById('ep-major-list');

    if (!openBtn || !backdrop || !form) return;

    let draftSkillSet = new Set();
    let selectedMajorName = '';
    let selectedMajorId = null;

    const closeMajorDropdown = () => {
        if (!majorDd || !majorPanel) return;
        majorDd.classList.remove('is-open');
        majorTrigger?.setAttribute('aria-expanded', 'false');
        majorPanel.hidden = true;
    };

    const renderMajorList = () => {
        if (!majorList) return;
        const q = (majorSearch?.value || '').trim().toLowerCase();
        const matched = q
            ? allStudyPrograms.filter((sp) => sp.name.toLowerCase().includes(q))
            : allStudyPrograms;
        const shown = q ? matched : matched.slice(0, 6);

        majorList.innerHTML = '';
        if (shown.length === 0) {
            majorList.innerHTML = '<div class="ep-sdd-empty">Jurusan tidak ditemukan.</div>';
            return;
        }
        shown.forEach((sp) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `ep-sdd-option${selectedMajorName === sp.name ? ' is-selected' : ''}`;
            btn.textContent = sp.name;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                selectedMajorName = sp.name;
                selectedMajorId = Number(sp.id);
                if (majorLabel) majorLabel.textContent = sp.name;
                setFieldError('err-ep-study-program', '');
                closeMajorDropdown();
            });
            majorList.appendChild(btn);
        });
        if (!q && matched.length > 6) {
            const hint = document.createElement('div');
            hint.className = 'ep-sdd-hint';
            hint.textContent = `Menampilkan 6 dari ${matched.length} jurusan. Ketik untuk mencari.`;
            majorList.appendChild(hint);
        }
    };

    majorTrigger?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !majorDd?.classList.contains('is-open');
        if (willOpen) {
            majorDd?.classList.add('is-open');
            majorTrigger.setAttribute('aria-expanded', 'true');
            if (majorPanel) majorPanel.hidden = false;
            if (majorSearch) majorSearch.value = '';
            renderMajorList();
            majorSearch?.focus();
        } else {
            closeMajorDropdown();
        }
    });
    majorPanel?.addEventListener('click', (e) => e.stopPropagation());
    majorSearch?.addEventListener('input', renderMajorList);
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#ep-major-dd')) closeMajorDropdown();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeMajorDropdown();
    });

    // Clear inline errors on input
    document.getElementById('ep-first-name')?.addEventListener('input', () => setFieldError('err-ep-first-name', ''));
    document.getElementById('ep-primary-role')?.addEventListener('input', () => setFieldError('err-ep-primary-role', ''));
    document.getElementById('ep-primary-skill')?.addEventListener('input', () => setFieldError('err-ep-primary-skill', ''));

    const closeModal = () => {
        closeMajorDropdown();
        backdrop.hidden = true;
    };

    openBtn.addEventListener('click', () => {
        if (!currentProfileData) return;
        document.getElementById('ep-first-name').value = currentProfileData.first_name || '';
        document.getElementById('ep-last-name').value = currentProfileData.last_name || '';
        document.getElementById('ep-university').value = currentProfileData.university || '';
        document.getElementById('ep-primary-role').value = currentProfileData.primary_role || '';
        document.getElementById('ep-primary-skill').value = currentProfileData.primary_skill || '';
        document.getElementById('ep-bio').value = currentProfileData.bio || '';
        document.getElementById('ep-github').value = currentProfileData.github_url || '';
        document.getElementById('ep-linkedin').value = currentProfileData.linkedin_url || '';
        document.getElementById('ep-portfolio').value = currentProfileData.portfolio_url || '';

        const matchedSp = allStudyPrograms.find((sp) => (
            (currentProfileData.study_program_id && Number(sp.id) === Number(currentProfileData.study_program_id))
            || (currentProfileData.study_program && sp.name.toLowerCase() === String(currentProfileData.study_program).trim().toLowerCase())
        ));
        selectedMajorName = matchedSp ? matchedSp.name : '';
        selectedMajorId = matchedSp ? Number(matchedSp.id) : null;
        if (majorLabel) majorLabel.textContent = selectedMajorName || 'Pilih Jurusan...';

        setFieldError('err-ep-first-name', '');
        setFieldError('err-ep-study-program', '');
        setFieldError('err-ep-primary-role', '');
        setFieldError('err-ep-primary-skill', '');
        draftSkillSet = new Set(currentSkillIds);
        renderEditSkillsPicker(draftSkillSet);
        if (feedbackEl) feedbackEl.hidden = true;
        backdrop.hidden = false;
    });

    closeX?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop && !saveBtn?.disabled) closeModal();
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentUserId || !saveBtn || saveBtn.disabled) return;

        const firstName = document.getElementById('ep-first-name').value.trim();
        const lastName = document.getElementById('ep-last-name').value.trim();
        const university = document.getElementById('ep-university').value.trim() || null;
        const primaryRole = document.getElementById('ep-primary-role').value.trim();
        const primarySkill = document.getElementById('ep-primary-skill').value.trim();
        const bio = document.getElementById('ep-bio').value.trim() || null;

        const rawGithub = document.getElementById('ep-github').value.trim();
        const rawLinkedin = document.getElementById('ep-linkedin').value.trim();
        const rawPortfolio = document.getElementById('ep-portfolio').value.trim();

        const githubUrl = rawGithub ? normalizeExternalUrl(rawGithub) : null;
        const linkedinUrl = rawLinkedin ? normalizeExternalUrl(rawLinkedin) : null;
        const portfolioUrl = rawPortfolio ? normalizeExternalUrl(rawPortfolio) : null;

        setFieldError('err-ep-first-name', '');
        setFieldError('err-ep-study-program', '');
        setFieldError('err-ep-primary-role', '');
        setFieldError('err-ep-primary-skill', '');
        if (feedbackEl) feedbackEl.hidden = true;

        let hasError = false;
        if (!firstName) {
            setFieldError('err-ep-first-name', 'Nama depan wajib diisi.');
            hasError = true;
        }
        const validMajor = allStudyPrograms.find((sp) => sp.name === selectedMajorName);
        if (!validMajor) {
            setFieldError('err-ep-study-program', 'Jurusan wajib dipilih.');
            hasError = true;
        }
        if (!primaryRole) {
            setFieldError('err-ep-primary-role', 'Peran Utama wajib diisi.');
            hasError = true;
        }
        if (!primarySkill) {
            setFieldError('err-ep-primary-skill', 'Fokus Keahlian wajib diisi.');
            hasError = true;
        }
        if ((rawGithub && !githubUrl) || (rawLinkedin && !linkedinUrl) || (rawPortfolio && !portfolioUrl)) {
            if (feedbackEl) {
                feedbackEl.textContent = 'URL Portfolio/GitHub/LinkedIn harus diawali http:// atau https://';
                feedbackEl.className = 'form-feedback is-error';
                feedbackEl.hidden = false;
            }
            hasError = true;
        }
        if (hasError) return;

        saveBtn.disabled = true;
        saveBtn.textContent = 'Menyimpan...';

        try {
            const { error: updErr } = await supabase
                .from('profiles')
                .update({
                    first_name: firstName,
                    last_name: lastName || null,
                    university,
                    study_program: validMajor.name,
                    study_program_id: Number(validMajor.id),
                    primary_role: primaryRole,
                    primary_skill: primarySkill,
                    bio,
                    github_url: githubUrl,
                    linkedin_url: linkedinUrl,
                    portfolio_url: portfolioUrl,
                })
                .eq('id', currentUserId);
            if (updErr) throw updErr;

            // Sync profile_skills
            const toRemove = [...currentSkillIds].filter((id) => !draftSkillSet.has(id));
            const toAdd = [...draftSkillSet].filter((id) => !currentSkillIds.has(id));
            if (toRemove.length > 0) {
                await supabase
                    .from('profile_skills')
                    .delete()
                    .eq('profile_id', currentUserId)
                    .in('skill_id', toRemove);
            }
            if (toAdd.length > 0) {
                await supabase
                    .from('profile_skills')
                    .insert(toAdd.map((sid) => ({ profile_id: currentUserId, skill_id: sid })));
            }

            closeModal();
            await loadCurrentUserProfile();
        } catch (err) {
            if (feedbackEl) {
                feedbackEl.textContent = err?.message || 'Gagal menyimpan perubahan profil.';
                feedbackEl.className = 'form-feedback is-error';
                feedbackEl.hidden = false;
            }
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Simpan Perubahan';
        }
    });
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

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initMobileNav();
        initMobileBottomNav();
        initLogoutButtons(supabase);
        initEditProfileModal();
        loadCurrentUserProfile();
    });
} else {
    initMobileNav();
    initMobileBottomNav();
    initLogoutButtons(supabase);
    initEditProfileModal();
    loadCurrentUserProfile();
}
