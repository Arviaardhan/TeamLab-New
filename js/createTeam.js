/**
 * createTeam.js
 * Menangani wizard pembuatan tim lomba baru (CreateTeam.html)
 * terintegrasi dengan Supabase Auth, public.skills, dan RPC public.create_team_with_leader().
 */

import { supabase } from './supabase.js';
import { initLogoutButtons } from './logoutModal.js';
import { initMobileBottomNav } from './mobileBottomNav.js';

export const COMPETITION_CATEGORIES = [
    'Teknologi & IT',
    'UI/UX & Desain Produk',
    'Bisnis & Kewirausahaan',
    'Karya Tulis & Riset',
    'Data & AI',
    'Rekayasa & IoT',
    'Sosial & Pendidikan',
    'Lainnya',
];

const MAX_DESCRIPTION_LENGTH = 500;
const MAX_ROLE_DESC_LENGTH = 250;
const MAX_POSITIONS = 20;
const MAX_SKILLS_PER_POSITION = 20;
const MAX_MEMBERS_PER_POSITION = 50;
const MAX_GOALS = 7;
const MAX_GOAL_LENGTH = 200;
const LOGIN_PAGE_URL = '../Auth/Login.html';

const wizardState = {
    currentStep: 1,
    teamName: '',
    competitionCategory: '',
    competitionTitle: '',
    competitionLink: '',
    competitionDeadline: '',
    applicationDeadline: '',
    whatsappLink: '',
    resourceLink: '',
    projectDescription: '',
    goals: [''],
    positions: [
        { role_name: '', description: '', required_members: 1, skill_ids: [] },
    ],
    sameInstitutionOnly: false,
    userUniversity: '',
};

/** @type {Map<number, { id: number, name: string, category: string }>} */
const activeSkillsMap = new Map();
let isSubmitting = false;

export function isValidHttpUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return true;
    if (!/^https?:\/\//i.test(trimmed)) return false;
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export function maskPrivateUrl(url) {
    const trimmed = String(url || '').trim();
    if (!trimmed) return 'Tidak diisi';
    try {
        const parsed = new URL(trimmed);
        return `${parsed.protocol}//${parsed.host}/•••••••• (Privat)`;
    } catch {
        return '•••••••• (Privat)';
    }
}

export function validateStep1(data) {
    const errors = {};
    if (!String(data.teamName || '').trim()) {
        errors.teamName = 'Nama tim wajib diisi.';
    }
    if (!String(data.competitionCategory || '').trim()) {
        errors.competitionCategory = 'Kategori kompetisi wajib dipilih.';
    }
    if (!String(data.competitionTitle || '').trim()) {
        errors.competitionTitle = 'Judul kompetisi wajib diisi.';
    }
    const compDl = String(data.competitionDeadline || '').trim();
    const appDl = String(data.applicationDeadline || '').trim();
    if (!compDl) {
        errors.competitionDeadline = 'Competition Deadline wajib diisi.';
    }
    if (!appDl) {
        errors.applicationDeadline = 'Application Deadline wajib diisi.';
    }
    if (compDl && appDl && appDl > compDl) {
        errors.applicationDeadline = 'Application Deadline tidak boleh melewati Competition Deadline.';
    }
    if (!isValidHttpUrl(data.competitionLink)) {
        errors.competitionLink = 'Link kompetisi harus diawali http:// atau https://.';
    }
    if (!isValidHttpUrl(data.whatsappLink)) {
        errors.whatsappLink = 'Link WhatsApp harus diawali http:// atau https://.';
    }
    if (!isValidHttpUrl(data.resourceLink)) {
        errors.resourceLink = 'Link guidebook/resource harus diawali http:// atau https://.';
    }
    return { valid: Object.keys(errors).length === 0, errors };
}

export function validateStep2(data) {
    const desc = String(data.projectDescription || '').trim();
    if (!desc) {
        return { valid: false, field: 'description', message: 'Deskripsi proyek wajib diisi.' };
    }
    if (desc.length > MAX_DESCRIPTION_LENGTH) {
        return {
            valid: false,
            field: 'description',
            message: `Deskripsi proyek maksimal ${MAX_DESCRIPTION_LENGTH} karakter.`,
        };
    }

    const goals = Array.isArray(data.goals) ? data.goals : [];
    const cleanedGoals = goals.map((g) => String(g || '').trim()).filter(Boolean);
    if (cleanedGoals.length < 1) {
        return { valid: false, field: 'goals', message: 'Minimal harus ada 1 Team Goal.' };
    }
    if (goals.length > MAX_GOALS) {
        return { valid: false, field: 'goals', message: `Maksimal ${MAX_GOALS} Team Goals.` };
    }
    for (let i = 0; i < goals.length; i += 1) {
        const g = String(goals[i] || '').trim();
        if (!g) {
            return { valid: false, field: 'goals', message: `Goal #${i + 1} tidak boleh kosong.` };
        }
        if (g.length > MAX_GOAL_LENGTH) {
            return { valid: false, field: 'goals', message: `Goal #${i + 1} maksimal ${MAX_GOAL_LENGTH} karakter.` };
        }
    }

    return { valid: true, field: null, message: '' };
}

export function validateStep3(positions, skillsMap = activeSkillsMap) {
    if (!Array.isArray(positions) || positions.length < 1) {
        return { valid: false, message: 'Minimal harus ada 1 posisi yang dibutuhkan.' };
    }
    if (positions.length > MAX_POSITIONS) {
        return { valid: false, message: `Maksimal ${MAX_POSITIONS} posisi per tim.` };
    }

    const seenNames = new Set();
    for (let i = 0; i < positions.length; i += 1) {
        const pos = positions[i];
        const roleName = String(pos.role_name || '').trim();
        if (!roleName) {
            return { valid: false, message: `Nama posisi #${i + 1} wajib diisi.` };
        }
        const normalized = roleName.toLowerCase();
        if (seenNames.has(normalized)) {
            return { valid: false, message: `Nama posisi "${roleName}" duplikat. Gunakan nama unik.` };
        }
        seenNames.add(normalized);

        const roleDesc = String(pos.description || '').trim();
        if (!roleDesc) {
            return { valid: false, message: `Deskripsi tugas untuk "${roleName}" wajib diisi.` };
        }
        if (roleDesc.length > MAX_ROLE_DESC_LENGTH) {
            return { valid: false, message: `Deskripsi tugas "${roleName}" maksimal ${MAX_ROLE_DESC_LENGTH} karakter.` };
        }

        const members = Number(pos.required_members);
        if (!Number.isInteger(members) || members < 1 || members > MAX_MEMBERS_PER_POSITION) {
            return {
                valid: false,
                message: `Jumlah anggota untuk "${roleName}" harus antara 1 hingga ${MAX_MEMBERS_PER_POSITION}.`,
            };
        }

        const skillIds = Array.isArray(pos.skill_ids) ? pos.skill_ids : [];
        if (skillIds.length < 1) {
            return {
                valid: false,
                message: `Pilih minimal 1 skill untuk posisi "${roleName}".`,
            };
        }
        if (skillIds.length > MAX_SKILLS_PER_POSITION) {
            return {
                valid: false,
                message: `Maksimal ${MAX_SKILLS_PER_POSITION} skill per posisi.`,
            };
        }
        for (const sid of skillIds) {
            if (!Number.isInteger(sid) || sid <= 0 || (skillsMap.size > 0 && !skillsMap.has(sid))) {
                return {
                    valid: false,
                    message: `Skill pada posisi "${roleName}" tidak valid atau tidak aktif.`,
                };
            }
        }
    }

    return { valid: true, message: '' };
}

export function buildCreateTeamPayload(state) {
    const compDate = String(state.competitionDeadline || '').trim();
    const appDate = String(state.applicationDeadline || '').trim();

    return {
        p_name: String(state.teamName || '').trim(),
        p_description: String(state.projectDescription || '').trim(),
        p_competition_name: String(state.competitionTitle || '').trim(),
        p_competition_category: String(state.competitionCategory || '').trim(),
        p_registration_link: String(state.competitionLink || '').trim() || null,
        p_deadline: compDate ? `${compDate}T23:59:59+00:00` : null,
        p_positions: state.positions.map((pos) => ({
            role_name: String(pos.role_name || '').trim(),
            description: String(pos.description || '').trim(),
            required_members: Number(pos.required_members),
            skill_ids: Array.isArray(pos.skill_ids) ? pos.skill_ids : [],
        })),
        p_whatsapp_link: String(state.whatsappLink || '').trim() || null,
        p_resource_link: String(state.resourceLink || '').trim() || null,
        p_competition_deadline: compDate || null,
        p_application_deadline: appDate || null,
        p_goals: (state.goals || []).map((g) => String(g || '').trim()).filter(Boolean),
        p_same_institution_only: Boolean(state.sameInstitutionOnly),
    };
}

export function formatCreateTeamError(error) {
    const code = String(error?.code || '');
    const msg = String(error?.message || '').toLowerCase();

    if (code === '42501' || msg.includes('authentication required')) {
        return 'Sesi login Anda telah berakhir. Silakan masuk kembali.';
    }
    if (code === '23505' || msg.includes('duplicate position')) {
        return 'Terdapat nama posisi yang duplikat dalam satu tim.';
    }
    if (code === '23503' && msg.includes('skill')) {
        return 'Salah satu skill yang dipilih tidak valid atau sudah tidak aktif.';
    }
    if (code === '23503' && msg.includes('profile')) {
        return 'Profil Anda belum lengkap. Silakan lengkapi profil terlebih dahulu.';
    }
    if (code === '22023') {
        return 'Data yang dikirim belum memenuhi format atau batas yang dipersyaratkan. Periksa kembali isian Anda.';
    }
    if (msg.includes('failed to fetch') || msg.includes('network')) {
        return 'Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';
    }
    return 'Terjadi kesalahan saat menyimpan tim. Silakan periksa data Anda dan coba lagi.';
}

/* ==========================================================================
   DOM & WIZARD CONTROLLER
   ========================================================================== */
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

function populateCategories() {
    const select = document.getElementById('competition-category');
    if (!select) return;
    COMPETITION_CATEGORIES.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        select.appendChild(opt);
    });
}

function setFieldError(inputId, errorId, message) {
    const inputEl = document.getElementById(inputId);
    const errEl = document.getElementById(errorId);
    if (inputEl) inputEl.classList.toggle('input-invalid', Boolean(message));
    if (errEl) {
        errEl.textContent = message || '';
        errEl.hidden = !message;
    }
}

function syncStep1FromDom() {
    wizardState.teamName = document.getElementById('team-name')?.value || '';
    wizardState.competitionCategory = document.getElementById('competition-category')?.value || '';
    wizardState.competitionTitle = document.getElementById('competition-title')?.value || '';
    wizardState.competitionLink = document.getElementById('competition-link')?.value || '';
    wizardState.competitionDeadline = document.getElementById('competition-deadline')?.value || '';
    wizardState.applicationDeadline = document.getElementById('application-deadline')?.value || '';
    wizardState.whatsappLink = document.getElementById('whatsapp-link')?.value || '';
    wizardState.resourceLink = document.getElementById('resource-link')?.value || '';
}

function syncStep2FromDom() {
    wizardState.projectDescription = document.getElementById('project-description')?.value || '';
}

function showStep(stepNumber) {
    wizardState.currentStep = stepNumber;
    for (let s = 1; s <= 4; s += 1) {
        const stepEl = document.getElementById(`step-${s}`);
        if (stepEl) stepEl.hidden = s !== stepNumber;

        const indicator = document.querySelector(`[data-step-indicator="${s}"]`);
        if (indicator) {
            indicator.classList.toggle('is-active', s === stepNumber);
            indicator.classList.toggle('is-done', s < stepNumber);
        }

        const line = document.querySelector(`[data-step-line="${s}"]`);
        if (line) {
            line.classList.toggle('is-done', s < stepNumber);
        }
    }
    if (stepNumber === 4) {
        renderReviewSummary();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderGoalsList() {
    const container = document.getElementById('goals-list');
    const badge = document.getElementById('goals-count-badge');
    const addBtn = document.getElementById('add-goal-btn');
    if (!container) return;

    container.innerHTML = '';
    if (badge) badge.textContent = `${wizardState.goals.length} / ${MAX_GOALS} Goals`;
    if (addBtn) addBtn.disabled = wizardState.goals.length >= MAX_GOALS;

    wizardState.goals.forEach((goalText, idx) => {
        const row = document.createElement('div');
        row.className = 'goal-row';

        const num = document.createElement('span');
        num.className = 'goal-index';
        num.textContent = String(idx + 1);

        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = MAX_GOAL_LENGTH;
        input.placeholder = 'e.g., Menyelesaikan prototype aplikasi sebelum batas pengumpulan.';
        input.value = goalText;
        input.addEventListener('input', (e) => {
            wizardState.goals[idx] = e.target.value;
        });

        row.append(num, input);

        if (wizardState.goals.length > 1) {
            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.className = 'btn-remove-role';
            rmBtn.textContent = 'Hapus';
            rmBtn.addEventListener('click', () => {
                wizardState.goals.splice(idx, 1);
                renderGoalsList();
            });
            row.appendChild(rmBtn);
        }

        container.appendChild(row);
    });
}

function buildSkillSelectOptions() {
    const frag = document.createDocumentFragment();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = activeSkillsMap.size > 0 ? '+ Pilih skill yang dibutuhkan...' : 'Memuat skill...';
    frag.appendChild(placeholder);

    const byCategory = new Map();
    activeSkillsMap.forEach((skill) => {
        if (!byCategory.has(skill.category)) byCategory.set(skill.category, []);
        byCategory.get(skill.category).push(skill);
    });

    byCategory.forEach((skills, category) => {
        const group = document.createElement('optgroup');
        group.label = category;
        skills.forEach((skill) => {
            const opt = document.createElement('option');
            opt.value = String(skill.id);
            opt.textContent = skill.name;
            group.appendChild(opt);
        });
        frag.appendChild(group);
    });
    return frag;
}

function renderRolesList() {
    const container = document.getElementById('roles-list');
    const badge = document.getElementById('roles-count-badge');
    const addBtn = document.getElementById('add-role-btn');
    if (!container) return;

    container.innerHTML = '';
    if (badge) badge.textContent = `${wizardState.positions.length} / ${MAX_POSITIONS} Posisi`;
    if (addBtn) addBtn.disabled = wizardState.positions.length >= MAX_POSITIONS;

    wizardState.positions.forEach((pos, idx) => {
        const card = document.createElement('div');
        card.className = 'role-card';

        const header = document.createElement('div');
        header.className = 'role-card-header';
        const title = document.createElement('span');
        title.className = 'role-card-title';
        title.textContent = `Posisi #${idx + 1}`;
        header.appendChild(title);

        if (wizardState.positions.length > 1) {
            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.className = 'btn-remove-role';
            rmBtn.textContent = 'Hapus Posisi';
            rmBtn.addEventListener('click', () => {
                wizardState.positions.splice(idx, 1);
                renderRolesList();
            });
            header.appendChild(rmBtn);
        }
        card.appendChild(header);

        const grid = document.createElement('div');
        grid.className = 'form-grid';

        // Role Name
        const nameGroup = document.createElement('div');
        nameGroup.className = 'form-group';
        const nameLabel = document.createElement('label');
        nameLabel.textContent = 'Role Name *';
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.placeholder = 'e.g., Interaction Designer';
        nameInput.value = pos.role_name;
        nameInput.addEventListener('input', (e) => { pos.role_name = e.target.value; });
        nameGroup.append(nameLabel, nameInput);

        // Required Members
        const memGroup = document.createElement('div');
        memGroup.className = 'form-group';
        const memLabel = document.createElement('label');
        memLabel.textContent = 'Required Members *';
        const memInput = document.createElement('input');
        memInput.type = 'number';
        memInput.min = '1';
        memInput.max = String(MAX_MEMBERS_PER_POSITION);
        memInput.value = String(pos.required_members);
        memInput.addEventListener('input', (e) => { pos.required_members = Number(e.target.value); });
        memGroup.append(memLabel, memInput);

        // Role Description (required, max 250 chars)
        const descGroup = document.createElement('div');
        descGroup.className = 'form-group span-2';
        const descRow = document.createElement('div');
        descRow.className = 'label-row';
        const descLabel = document.createElement('label');
        descLabel.textContent = 'Role Description *';
        const descCounter = document.createElement('span');
        descCounter.className = 'char-counter';
        descCounter.textContent = `${(pos.description || '').length}/${MAX_ROLE_DESC_LENGTH}`;
        descRow.append(descLabel, descCounter);

        const descInput = document.createElement('textarea');
        descInput.rows = 3;
        descInput.maxLength = MAX_ROLE_DESC_LENGTH;
        descInput.placeholder = 'Jelaskan tanggung jawab posisi ini (maks. 250 karakter)...';
        descInput.value = pos.description || '';
        descInput.addEventListener('input', (e) => {
            pos.description = e.target.value;
            descCounter.textContent = `${e.target.value.length}/${MAX_ROLE_DESC_LENGTH}`;
        });
        descGroup.append(descRow, descInput);

        // Skill Picker
        const skillGroup = document.createElement('div');
        skillGroup.className = 'form-group span-2';
        const skillLabel = document.createElement('label');
        skillLabel.textContent = 'Required Skills * (minimal 1 skill aktif)';
        const skillSelect = document.createElement('select');
        skillSelect.appendChild(buildSkillSelectOptions());
        skillSelect.addEventListener('change', (e) => {
            const sid = Number(e.target.value);
            if (sid && !pos.skill_ids.includes(sid) && pos.skill_ids.length < MAX_SKILLS_PER_POSITION) {
                pos.skill_ids.push(sid);
                renderRolesList();
            }
            e.target.value = '';
        });

        const chipsWrap = document.createElement('div');
        chipsWrap.className = 'skill-chips';
        pos.skill_ids.forEach((sid) => {
            const skill = activeSkillsMap.get(sid);
            const chip = document.createElement('span');
            chip.className = 'skill-chip';
            chip.textContent = skill ? skill.name : `Skill #${sid}`;

            const rmChip = document.createElement('button');
            rmChip.type = 'button';
            rmChip.className = 'skill-chip-remove';
            rmChip.setAttribute('aria-label', `Hapus skill ${skill ? skill.name : sid}`);
            rmChip.textContent = '×';
            rmChip.addEventListener('click', () => {
                pos.skill_ids = pos.skill_ids.filter((id) => id !== sid);
                renderRolesList();
            });
            chip.appendChild(rmChip);
            chipsWrap.appendChild(chip);
        });

        skillGroup.append(skillLabel, skillSelect, chipsWrap);
        grid.append(nameGroup, memGroup, descGroup, skillGroup);
        card.appendChild(grid);
        container.appendChild(card);
    });
}

function renderReviewSummary() {
    const container = document.getElementById('review-summary');
    if (!container) return;

    wizardState.sameInstitutionOnly = document.querySelector('input[name="same_institution_only"]:checked')?.value === 'true';

    const goalsHtml = wizardState.goals
        .map((g) => g.trim())
        .filter(Boolean)
        .map((g) => `<li>${g}</li>`)
        .join('');

    const rolesHtml = wizardState.positions
        .map((pos) => {
            const skillNames = pos.skill_ids
                .map((sid) => activeSkillsMap.get(sid)?.name || `Skill #${sid}`)
                .join(', ');
            return `
            <div class="review-role-item">
                <strong>${pos.role_name}</strong> (${pos.required_members} anggota)<br>
                <p style="font-size:0.85rem;color:#334155;margin:4px 0;">${pos.description}</p>
                <span style="font-size:0.8125rem;color:#64748B;">Skills: ${skillNames}</span>
            </div>`;
        })
        .join('');

    container.innerHTML = `
        <div class="review-box">
            <h3>A. Team &amp; Competition Information</h3>
            <div class="review-grid">
                <div class="review-item"><span>Team Name</span><strong>${wizardState.teamName}</strong></div>
                <div class="review-item"><span>University / Campus</span><strong>${wizardState.userUniversity || 'Terdaftar di Profil'}</strong></div>
                <div class="review-item"><span>Category</span><strong>${wizardState.competitionCategory}</strong></div>
                <div class="review-item"><span>Competition Title</span><strong>${wizardState.competitionTitle}</strong></div>
                <div class="review-item"><span>Competition Deadline</span><strong>${wizardState.competitionDeadline}</strong></div>
                <div class="review-item"><span>Application Deadline</span><strong>${wizardState.applicationDeadline}</strong></div>
                <div class="review-item"><span>Competition Link</span><strong>${wizardState.competitionLink || 'Tidak diisi'}</strong></div>
                <div class="review-item"><span>WhatsApp Contact</span><strong>${maskPrivateUrl(wizardState.whatsappLink)}</strong></div>
                <div class="review-item"><span>Batasan Instansi</span><strong>${wizardState.sameInstitutionOnly ? 'Hanya satu instansi' : 'Bebas lintas instansi'}</strong></div>
                <div class="review-item span-2"><span>Guidebook / Resource Link</span><strong>${wizardState.resourceLink || 'Tidak diisi'}</strong></div>
            </div>
        </div>
        <div class="review-box">
            <h3>B. Project Details &amp; Team Goals</h3>
            <p style="font-size:0.9375rem;color:#1E293B;white-space:pre-wrap;margin-bottom:12px;">${wizardState.projectDescription}</p>
            <strong style="font-size:0.8125rem;color:#0F766E;display:block;margin-bottom:6px;">Team Goals:</strong>
            <ol style="padding-left:20px;font-size:0.9rem;color:#1E293B;display:flex;flex-direction:column;gap:4px;">${goalsHtml}</ol>
        </div>
        <div class="review-box">
            <h3>C. Needed Roles (${wizardState.positions.length})</h3>
            ${rolesHtml}
        </div>
    `;
}

async function loadInitialUserAndSkills(userId) {
    const statusEl = document.getElementById('skills-load-status');
    try {
        const [skillsRes, profileRes] = await Promise.all([
            supabase
                .from('skills')
                .select('id, name, category')
                .eq('is_active', true)
                .order('category', { ascending: true })
                .order('name', { ascending: true }),
            supabase
                .from('profiles')
                .select('university')
                .eq('id', userId)
                .maybeSingle(),
        ]);

        if (skillsRes.error) throw skillsRes.error;
        if (profileRes.data?.university) {
            wizardState.userUniversity = profileRes.data.university;
        }

        activeSkillsMap.clear();
        (skillsRes.data || []).forEach((s) => activeSkillsMap.set(Number(s.id), s));
        if (statusEl) statusEl.hidden = true;
        renderGoalsList();
        renderRolesList();
    } catch (err) {
        if (statusEl) {
            statusEl.textContent = 'Gagal memuat daftar master skill. Silakan muat ulang halaman.';
            statusEl.hidden = false;
        }
        console.error('[TeamLab CreateTeam] Gagal memuat data awal:', err);
    }
}

async function handleCreateTeamSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const feedbackEl = document.getElementById('submit-feedback');
    const submitBtn = document.getElementById('submit-team-btn');
    if (feedbackEl) feedbackEl.hidden = true;

    const s1 = validateStep1(wizardState);
    const s2 = validateStep2(wizardState);
    const s3 = validateStep3(wizardState.positions, activeSkillsMap);
    if (!s1.valid || !s2.valid || !s3.valid) {
        if (feedbackEl) {
            feedbackEl.textContent = 'Beberapa data belum valid. Silakan periksa kembali tahapan sebelumnya.';
            feedbackEl.className = 'form-feedback feedback-error';
            feedbackEl.hidden = false;
        }
        return;
    }

    isSubmitting = true;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Menyimpan Tim...';
    }

    try {
        const selectedSameInst = document.querySelector('input[name="same_institution_only"]:checked')?.value === 'true';
        wizardState.sameInstitutionOnly = selectedSameInst;
        const payload = buildCreateTeamPayload(wizardState);
        const { data: teamId, error } = await supabase.rpc('create_team_with_leader', payload);

        if (error) {
            throw error;
        }

        try {
            sessionStorage.setItem('teamlab_last_created_team_id', String(teamId));
        } catch {
            // Abaikan jika sessionStorage tidak tersedia
        }

        document.getElementById('create-team-app').hidden = true;
        document.getElementById('success-team-id').textContent = `#${teamId}`;
        document.getElementById('success-team-name').textContent = wizardState.teamName;

        const totalPositions = wizardState.positions.length;
        const totalSlots = wizardState.positions.reduce(
            (sum, pos) => sum + Math.max(1, Number(pos.required_members) || 1),
            0,
        );
        const positionsEl = document.getElementById('success-positions-count');
        if (positionsEl) {
            positionsEl.textContent = `${totalPositions} Posisi (${totalSlots} Slot)`;
        }

        const deadlineEl = document.getElementById('success-app-deadline');
        if (deadlineEl) {
            deadlineEl.textContent = formatDateIndoReadable(wizardState.applicationDeadline);
        }

        const todayStr = formatDateInputLocal(new Date());
        const isOpen = Boolean(
            wizardState.applicationDeadline &&
            wizardState.applicationDeadline >= todayStr &&
            totalPositions > 0,
        );
        const statusEl = document.getElementById('success-recruitment-status');
        if (statusEl) {
            statusEl.textContent = isOpen ? 'Open' : 'Closed';
            statusEl.classList.toggle('is-open', isOpen);
            statusEl.classList.toggle('is-closed', !isOpen);
        }

        const detailLink = document.getElementById('success-detail-link');
        if (detailLink) {
            detailLink.href = `../Explore%20Teams/TeamDetail.html?id=${encodeURIComponent(teamId)}`;
        }
        document.getElementById('create-team-success').hidden = false;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
        if (feedbackEl) {
            feedbackEl.textContent = formatCreateTeamError(err);
            feedbackEl.className = 'form-feedback feedback-error';
            feedbackEl.hidden = false;
        }
        console.error('[TeamLab CreateTeam] RPC error:', err);
    } finally {
        isSubmitting = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Post Recruitment';
        }
    }
}

function formatDateInputLocal(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateIndoReadable(dateStr) {
    if (!dateStr) return 'Belum dipilih';
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

function initDeadlinePickerUX() {
    const compInput = document.getElementById('competition-deadline');
    const appInput = document.getElementById('application-deadline');
    const compPreview = document.getElementById('competition-deadline-preview');
    const appPreview = document.getElementById('application-deadline-preview');
    const summaryEl = document.getElementById('deadline-timeline-summary');
    if (!compInput || !appInput) return;

    const todayStr = formatDateInputLocal(new Date());
    compInput.min = todayStr;
    appInput.min = todayStr;

    const updatePreviewsAndBounds = () => {
        if (compInput.value) {
            appInput.max = compInput.value;
            if (compPreview) {
                compPreview.textContent = formatDateIndoReadable(compInput.value);
                compPreview.classList.add('is-selected');
            }
        } else {
            appInput.removeAttribute('max');
            if (compPreview) {
                compPreview.textContent = 'Belum dipilih';
                compPreview.classList.remove('is-selected');
            }
        }

        if (appInput.value) {
            if (appPreview) {
                appPreview.textContent = formatDateIndoReadable(appInput.value);
                appPreview.classList.add('is-selected');
            }
        } else if (appPreview) {
            appPreview.textContent = 'Belum dipilih';
            appPreview.classList.remove('is-selected');
        }

        if (summaryEl) {
            if (compInput.value && appInput.value) {
                const c = new Date(`${compInput.value}T00:00:00`);
                const a = new Date(`${appInput.value}T00:00:00`);
                const diffDays = Math.round((c - a) / (1000 * 60 * 60 * 24));
                if (diffDays < 0) {
                    summaryEl.textContent = 'Batas lamaran melebihi tanggal lomba';
                    summaryEl.classList.add('is-warning');
                } else if (diffDays === 0) {
                    summaryEl.textContent = 'Lamaran ditutup di hari lomba';
                    summaryEl.classList.remove('is-warning');
                } else {
                    summaryEl.textContent = `Jeda ${diffDays} hari sebelum lomba`;
                    summaryEl.classList.remove('is-warning');
                }
            } else {
                summaryEl.textContent = 'Pilih tanggal lomba & batas lamaran';
                summaryEl.classList.remove('is-warning');
            }
        }
    };

    document.querySelectorAll('.date-input-wrap').forEach((wrap) => {
        wrap.addEventListener('click', (e) => {
            const input = wrap.querySelector('input[type="date"]');
            if (!input) return;
            if (e.target !== input) {
                input.focus();
                if (typeof input.showPicker === 'function') {
                    try {
                        input.showPicker();
                    } catch (_) {
                        // Ignore browser gesture restrictions
                    }
                }
            }
        });
    });

    document.querySelectorAll('[data-comp-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const days = Number(btn.getAttribute('data-comp-preset') || '0');
            const target = new Date();
            target.setDate(target.getDate() + days);
            compInput.value = formatDateInputLocal(target);
            if (appInput.value && appInput.value > compInput.value) {
                appInput.value = compInput.value;
            }
            updatePreviewsAndBounds();
            clearFieldError('competition-deadline');
            clearFieldError('application-deadline');
        });
    });

    document.querySelectorAll('[data-app-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const offsetDays = Number(btn.getAttribute('data-app-preset') || '0');
            if (!compInput.value) {
                const defaultComp = new Date();
                defaultComp.setDate(defaultComp.getDate() + 14);
                compInput.value = formatDateInputLocal(defaultComp);
            }
            const base = new Date(`${compInput.value}T00:00:00`);
            base.setDate(base.getDate() - offsetDays);
            const candidateStr = formatDateInputLocal(base);
            appInput.value = candidateStr < todayStr ? todayStr : candidateStr;
            updatePreviewsAndBounds();
            clearFieldError('application-deadline');
        });
    });

    compInput.addEventListener('change', updatePreviewsAndBounds);
    appInput.addEventListener('change', updatePreviewsAndBounds);
    updatePreviewsAndBounds();
}

function bindWizardEvents() {
    initDeadlinePickerUX();
    const descEl = document.getElementById('project-description');
    const counterEl = document.getElementById('description-counter');
    if (descEl && counterEl) {
        descEl.addEventListener('input', () => {
            const len = descEl.value.length;
            counterEl.textContent = `${len}/${MAX_DESCRIPTION_LENGTH}`;
            counterEl.classList.toggle('is-limit', len >= MAX_DESCRIPTION_LENGTH);
        });
    }

    document.querySelectorAll('[data-next-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = Number(btn.getAttribute('data-next-step'));
            if (wizardState.currentStep === 1) {
                syncStep1FromDom();
                const res = validateStep1(wizardState);
                setFieldError('team-name', 'error-team-name', res.errors.teamName);
                setFieldError('competition-category', 'error-competition-category', res.errors.competitionCategory);
                setFieldError('competition-title', 'error-competition-title', res.errors.competitionTitle);
                setFieldError('competition-deadline', 'error-competition-deadline', res.errors.competitionDeadline);
                setFieldError('application-deadline', 'error-application-deadline', res.errors.applicationDeadline);
                setFieldError('competition-link', 'error-competition-link', res.errors.competitionLink);
                setFieldError('whatsapp-link', 'error-whatsapp-link', res.errors.whatsappLink);
                setFieldError('resource-link', 'error-resource-link', res.errors.resourceLink);
                if (!res.valid) return;
            } else if (wizardState.currentStep === 2) {
                syncStep2FromDom();
                const res = validateStep2(wizardState);
                setFieldError('project-description', 'error-project-description', res.field === 'description' ? res.message : '');
                const goalsErr = document.getElementById('error-team-goals');
                if (goalsErr) {
                    goalsErr.textContent = res.field === 'goals' ? res.message : '';
                    goalsErr.hidden = res.field !== 'goals';
                }
                if (!res.valid) return;
            } else if (wizardState.currentStep === 3) {
                const res = validateStep3(wizardState.positions, activeSkillsMap);
                const errEl = document.getElementById('error-roles-step');
                if (errEl) {
                    errEl.textContent = res.valid ? '' : res.message;
                    errEl.hidden = res.valid;
                }
                if (!res.valid) return;
            }
            showStep(target);
        });
    });

    document.querySelectorAll('[data-prev-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (wizardState.currentStep === 2) syncStep2FromDom();
            showStep(Number(btn.getAttribute('data-prev-step')));
        });
    });

    document.getElementById('add-goal-btn')?.addEventListener('click', () => {
        if (wizardState.goals.length < MAX_GOALS) {
            wizardState.goals.push('');
            renderGoalsList();
        }
    });

    document.getElementById('add-role-btn')?.addEventListener('click', () => {
        if (wizardState.positions.length < MAX_POSITIONS) {
            wizardState.positions.push({ role_name: '', description: '', required_members: 1, skill_ids: [] });
            renderRolesList();
        }
    });

    document.getElementById('create-team-form')?.addEventListener('submit', handleCreateTeamSubmit);

    document.getElementById('create-another-btn')?.addEventListener('click', () => {
        window.location.reload();
    });
}

async function initCreateTeamPage() {
    const guardEl = document.getElementById('auth-guard-status');
    const guardText = document.getElementById('auth-guard-text');
    const appEl = document.getElementById('create-team-app');
    if (!guardEl || !appEl) return;

    initMobileNav();
    initMobileBottomNav();
    initLogoutButtons(supabase);
    populateCategories();
    bindWizardEvents();

    try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data?.session?.user) {
            if (guardText) guardText.textContent = 'Sesi login tidak ditemukan. Mengalihkan ke halaman Login...';
            window.location.replace(LOGIN_PAGE_URL);
            return;
        }

        guardEl.hidden = true;
        appEl.hidden = false;
        await loadInitialUserAndSkills(data.session.user.id);
    } catch (err) {
        if (guardText) guardText.textContent = 'Gagal memeriksa sesi login. Silakan muat ulang halaman.';
        console.error('[TeamLab CreateTeam] Session guard error:', err);
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initCreateTeamPage);
    } else {
        initCreateTeamPage();
    }
}
