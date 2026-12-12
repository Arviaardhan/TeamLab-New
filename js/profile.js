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

        const [profileResult, skillsResult] = await Promise.all([
            fetchUserProfile(userId),
            fetchUserSkills(userId),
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

        renderProfile(
            profileResult.profile,
            skillsResult.skills,
            Boolean(skillsResult.error)
        );
    } catch (err) {
        setProfileStatus(
            'error',
            'Terjadi gangguan jaringan saat mengambil data profil. Periksa koneksi internet Anda lalu muat ulang halaman.'
        );
        console.error('[TeamLab Profile] Unexpected error saat memuat profil:', err);
    }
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
        loadCurrentUserProfile();
    });
} else {
    initMobileNav();
    initMobileBottomNav();
    initLogoutButtons(supabase);
    loadCurrentUserProfile();
}
