/**
 * auth.js
 * Menangani fitur autentikasi TeamLab (Register & Login via Supabase Auth).
 */

import { supabase } from './supabase.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const MIN_PASSWORD_LENGTH = 6;
const REDIRECT_DELAY_MS = 1000;

let isSubmitting = false;

/**
 * Menampilkan pesan status (error / success / info) pada form autentikasi.
 * @param {HTMLElement | null} feedbackEl
 * @param {'error' | 'success' | 'info'} type
 * @param {string} message
 */
function showFeedback(feedbackEl, type, message) {
    if (!feedbackEl) return;

    feedbackEl.textContent = message;
    feedbackEl.className = `form-feedback feedback-${type}`;
    feedbackEl.hidden = false;
}

/**
 * Menyembunyikan pesan status pada form autentikasi.
 * @param {HTMLElement | null} feedbackEl
 */
function clearFeedback(feedbackEl) {
    if (!feedbackEl) return;

    feedbackEl.textContent = '';
    feedbackEl.className = 'form-feedback';
    feedbackEl.hidden = true;
}

/**
 * Menghapus penanda error visual pada seluruh input form.
 * @param {HTMLFormElement} formEl
 */
function clearInvalidStates(formEl) {
    formEl.querySelectorAll('.input-invalid').forEach((el) => {
        el.classList.remove('input-invalid');
        el.removeAttribute('aria-invalid');
    });
}

/**
 * Menandai dan memfokuskan field yang gagal validasi.
 * @param {HTMLFormElement} formEl
 * @param {string | null} fieldId
 */
function markFieldInvalid(formEl, fieldId) {
    if (!fieldId) return;

    const fieldEl = formEl.querySelector(`#${fieldId}`);
    if (fieldEl) {
        fieldEl.classList.add('input-invalid');
        fieldEl.setAttribute('aria-invalid', 'true');
        fieldEl.focus();
    }
}

/**
 * Mengatur status loading tombol submit agar tidak bisa ditekan berkali-kali.
 * @param {HTMLButtonElement | null} submitBtn
 * @param {boolean} loading
 * @param {string} [loadingText='Memproses...']
 */
function setLoadingState(submitBtn, loading, loadingText = 'Memproses...') {
    if (!submitBtn) return;

    if (!submitBtn.dataset.defaultLabel) {
        submitBtn.dataset.defaultLabel = submitBtn.textContent.trim();
    }

    submitBtn.disabled = loading;
    submitBtn.setAttribute('aria-busy', String(loading));

    if (loading) {
        submitBtn.innerHTML = `<span class="btn-loading"><span class="btn-spinner" aria-hidden="true"></span>${loadingText}</span>`;
    } else {
        submitBtn.textContent = submitBtn.dataset.defaultLabel;
    }
}

/**
 * Mengaktifkan tombol icon mata (tampilkan / sembunyikan password) pada form.
 * @param {ParentNode} [root=document]
 */
export function initPasswordToggles(root = document) {
    const toggleButtons = root.querySelectorAll('.toggle-password');

    toggleButtons.forEach((button) => {
        if (!(button instanceof HTMLButtonElement)) return;
        if (button.dataset.toggleBound === 'true') return;

        button.dataset.toggleBound = 'true';

        button.addEventListener('click', () => {
            const targetId = button.dataset.target;
            const inputEl = targetId ? document.getElementById(targetId) : null;
            if (!(inputEl instanceof HTMLInputElement)) return;

            const isCurrentlyHidden = inputEl.type === 'password';
            inputEl.type = isCurrentlyHidden ? 'text' : 'password';

            const eyeOpen = button.querySelector('.eye-open');
            const eyeClosed = button.querySelector('.eye-closed');
            if (eyeOpen) eyeOpen.hidden = isCurrentlyHidden;
            if (eyeClosed) eyeClosed.hidden = !isCurrentlyHidden;

            button.setAttribute('aria-pressed', String(isCurrentlyHidden));
            button.setAttribute(
                'aria-label',
                isCurrentlyHidden ? 'Sembunyikan password' : 'Tampilkan password'
            );
        });
    });
}

/**
 * Memuat daftar program studi aktif dari tabel public.study_programs ke dropdown.
 * Value option menggunakan ID program studi (bukan nama).
 * @param {HTMLSelectElement | null} selectEl
 * @param {HTMLElement | null} feedbackEl
 * @returns {Promise<boolean>}
 */
export async function loadActiveStudyPrograms(selectEl, feedbackEl) {
    if (!selectEl) return false;

    selectEl.disabled = true;
    selectEl.innerHTML = '';

    const loadingOption = document.createElement('option');
    loadingOption.value = '';
    loadingOption.disabled = true;
    loadingOption.selected = true;
    loadingOption.textContent = 'Memuat program studi...';
    selectEl.appendChild(loadingOption);

    try {
        const { data, error } = await supabase
            .from('study_programs')
            .select('id, code, name')
            .eq('is_active', true)
            .order('id', { ascending: true });

        if (error) {
            throw error;
        }

        selectEl.innerHTML = '';

        const placeholderOption = document.createElement('option');
        placeholderOption.value = '';
        placeholderOption.disabled = true;
        placeholderOption.selected = true;
        placeholderOption.textContent = 'Pilih Program Studi';
        selectEl.appendChild(placeholderOption);

        if (!Array.isArray(data) || data.length === 0) {
            placeholderOption.textContent = 'Program studi tidak tersedia';
            showFeedback(
                feedbackEl,
                'error',
                'Daftar program studi aktif belum tersedia. Silakan coba beberapa saat lagi.'
            );
            return false;
        }

        data.forEach((program) => {
            const option = document.createElement('option');
            option.value = String(program.id);
            option.textContent = program.name;
            selectEl.appendChild(option);
        });

        selectEl.disabled = false;
        return true;
    } catch (err) {
        selectEl.innerHTML = '';

        const errorOption = document.createElement('option');
        errorOption.value = '';
        errorOption.disabled = true;
        errorOption.selected = true;
        errorOption.textContent = 'Gagal memuat program studi';
        selectEl.appendChild(errorOption);

        showFeedback(
            feedbackEl,
            'error',
            'Gagal memuat daftar program studi dari server. Periksa koneksi Anda lalu muat ulang halaman.'
        );
        console.error('[TeamLab Register] Gagal memuat study_programs:', err);
        return false;
    }
}

/**
 * Memvalidasi seluruh field wajib form Register di sisi frontend.
 * @param {{
 *   firstName: string,
 *   lastName: string,
 *   email: string,
 *   password: string,
 *   confirmPassword: string,
 *   university: string,
 *   studyProgramId: string
 * }} values
 * @returns {{ valid: boolean, field: string | null, message: string }}
 */
export function validateRegisterInput(values) {
    if (!values.firstName) {
        return {
            valid: false,
            field: 'first_name',
            message: 'Nama depan wajib diisi.',
        };
    }

    if (!values.lastName) {
        return {
            valid: false,
            field: 'last_name',
            message: 'Nama belakang wajib diisi.',
        };
    }

    if (!values.email) {
        return {
            valid: false,
            field: 'email',
            message: 'Email wajib diisi.',
        };
    }

    if (!EMAIL_REGEX.test(values.email)) {
        return {
            valid: false,
            field: 'email',
            message: 'Format email tidak valid. Masukkan alamat email yang benar.',
        };
    }

    if (!values.password) {
        return {
            valid: false,
            field: 'password',
            message: 'Password wajib diisi.',
        };
    }

    if (values.password.length < MIN_PASSWORD_LENGTH) {
        return {
            valid: false,
            field: 'password',
            message: `Password minimal harus terdiri dari ${MIN_PASSWORD_LENGTH} karakter.`,
        };
    }

    if (!values.confirmPassword) {
        return {
            valid: false,
            field: 'confirm_password',
            message: 'Konfirmasi password wajib diisi.',
        };
    }

    if (values.password !== values.confirmPassword) {
        return {
            valid: false,
            field: 'confirm_password',
            message: 'Password dan konfirmasi password tidak cocok.',
        };
    }

    if (!values.university) {
        return {
            valid: false,
            field: 'university',
            message: 'Universitas wajib dipilih.',
        };
    }

    if (!values.studyProgramId) {
        return {
            valid: false,
            field: 'study_program_id',
            message: 'Program studi wajib dipilih.',
        };
    }

    if (!POSITIVE_INT_REGEX.test(values.studyProgramId)) {
        return {
            valid: false,
            field: 'study_program_id',
            message: 'Program studi yang dipilih tidak valid.',
        };
    }

    return { valid: true, field: null, message: '' };
}

/**
 * Memvalidasi field wajib form Login di sisi frontend.
 * @param {{ email: string, password: string }} values
 * @returns {{ valid: boolean, field: string | null, message: string }}
 */
export function validateLoginInput(values) {
    if (!values.email) {
        return {
            valid: false,
            field: 'email',
            message: 'Email wajib diisi.',
        };
    }

    if (!EMAIL_REGEX.test(values.email)) {
        return {
            valid: false,
            field: 'email',
            message: 'Format email tidak valid. Masukkan alamat email yang benar.',
        };
    }

    if (!values.password) {
        return {
            valid: false,
            field: 'password',
            message: 'Password wajib diisi.',
        };
    }

    return { valid: true, field: null, message: '' };
}

/**
 * Menerjemahkan pesan error Supabase Auth / database trigger ke bahasa Indonesia yang jelas.
 * @param {Error | { message?: string, code?: string, status?: number }} error
 * @returns {string}
 */
export function formatSupabaseAuthError(error) {
    const rawMessage = (error?.message || '').toLowerCase();
    const errorCode = (error?.code || '').toLowerCase();

    if (
        rawMessage.includes('invalid login credentials') ||
        errorCode === 'invalid_credentials'
    ) {
        return 'Email atau password salah. Silakan periksa kembali.';
    }

    if (
        rawMessage.includes('email not confirmed') ||
        errorCode === 'email_not_confirmed'
    ) {
        return 'Email Anda belum diverifikasi. Silakan periksa kotak masuk atau folder spam email Anda terlebih dahulu.';
    }

    if (
        rawMessage.includes('already registered') ||
        rawMessage.includes('already been registered') ||
        errorCode === 'user_already_exists'
    ) {
        return 'Email ini sudah terdaftar. Silakan masuk melalui halaman Login.';
    }

    if (
        rawMessage.includes('invalid email') ||
        rawMessage.includes('unable to validate email') ||
        (rawMessage.includes('email address') && rawMessage.includes('invalid'))
    ) {
        return 'Format email tidak valid atau tidak dapat digunakan. Periksa kembali email Anda.';
    }

    if (
        rawMessage.includes('password should be at least') ||
        rawMessage.includes('weak password') ||
        errorCode === 'weak_password'
    ) {
        return `Password terlalu lemah. Gunakan minimal ${MIN_PASSWORD_LENGTH} karakter.`;
    }

    if (
        rawMessage.includes('rate limit') ||
        rawMessage.includes('too many requests') ||
        errorCode === 'over_email_send_rate_limit' ||
        error?.status === 429
    ) {
        return 'Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.';
    }

    if (
        rawMessage.includes('study_program') ||
        rawMessage.includes('database error saving new user')
    ) {
        return 'Pendaftaran gagal karena program studi tidak valid atau sudah tidak aktif. Muat ulang halaman lalu pilih program studi yang tersedia.';
    }

    if (
        rawMessage.includes('failed to fetch') ||
        rawMessage.includes('networkerror') ||
        rawMessage.includes('network request failed')
    ) {
        return 'Gagal terhubung ke server Supabase. Periksa koneksi internet Anda lalu coba lagi.';
    }

    if (rawMessage.includes('signup is disabled') || errorCode === 'signup_disabled') {
        return 'Pendaftaran akun baru saat ini sedang dinonaktifkan oleh administrator.';
    }

    return error?.message
        ? `Autentikasi gagal: ${error.message}`
        : 'Terjadi kesalahan saat memproses permintaan. Silakan coba lagi.';
}

/**
 * Menangani submit form Register ke Supabase Auth (supabase.auth.signUp).
 * Profil pada public.profiles dibuat otomatis oleh trigger public.handle_new_user().
 * @param {SubmitEvent} event
 */
async function handleRegisterSubmit(event) {
    event.preventDefault();

    if (isSubmitting) return;

    const formEl = event.currentTarget;
    if (!(formEl instanceof HTMLFormElement)) return;

    const feedbackEl = document.getElementById('register-feedback');
    const submitBtn = document.getElementById('register-submit-btn');

    clearFeedback(feedbackEl);
    clearInvalidStates(formEl);
    const resendWrap = document.getElementById('resend-verification-wrap');
    if (resendWrap) resendWrap.hidden = true;

    const firstName = (formEl.elements.namedItem('first_name')?.value || '').trim();
    const lastName = (formEl.elements.namedItem('last_name')?.value || '').trim();
    const email = (formEl.elements.namedItem('email')?.value || '').trim();
    const password = formEl.elements.namedItem('password')?.value || '';
    const confirmPassword = formEl.elements.namedItem('confirm_password')?.value || '';
    const university = (formEl.elements.namedItem('university')?.value || '').trim();
    const studyProgramId = (formEl.elements.namedItem('study_program_id')?.value || '').trim();
    const primarySkill = (formEl.elements.namedItem('skill')?.value || '').trim();
    const primaryRole = (formEl.elements.namedItem('peran')?.value || '').trim();

    const validation = validateRegisterInput({
        firstName,
        lastName,
        email,
        password,
        confirmPassword,
        university,
        studyProgramId,
    });

    if (!validation.valid) {
        showFeedback(feedbackEl, 'error', validation.message);
        markFieldInvalid(formEl, validation.field);
        return;
    }

    // Metadata dikirim ke auth.users dan diproses otomatis oleh trigger public.handle_new_user().
    // confirm_password dan password TIDAK pernah dikirim sebagai metadata.
    const metadata = {
        first_name: firstName,
        last_name: lastName,
        university,
        study_program_id: String(studyProgramId),
    };

    if (primarySkill) {
        metadata.primary_skill = primarySkill;
    }

    if (primaryRole) {
        metadata.primary_role = primaryRole;
    }

    isSubmitting = true;
    let willRedirect = false;
    setLoadingState(submitBtn, true, 'Memproses pendaftaran...');

    try {
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: metadata,
            },
        });

        if (error) {
            const rawMsg = String(error.message || '').toLowerCase();
            if (error.code === 'email_not_confirmed' || rawMsg.includes('email not confirmed')) {
                showFeedback(
                    feedbackEl,
                    'error',
                    'Email Anda belum diverifikasi. Silakan masukkan kode OTP 6 digit untuk mengaktifkan akun.'
                );
                const goVerifyLink = document.getElementById('go-verify-link');
                if (goVerifyLink) {
                    goVerifyLink.href = `VerifyEmail.html?email=${encodeURIComponent(email)}`;
                }
                if (resendWrap) resendWrap.hidden = false;
                return;
            }
            showFeedback(feedbackEl, 'error', formatSupabaseAuthError(error));
            return;
        }

        // Supabase dapat mengembalikan user dengan identities kosong jika email sudah terdaftar
        // saat proteksi enumerasi email & konfirmasi email aktif.
        if (
            data?.user &&
            Array.isArray(data.user.identities) &&
            data.user.identities.length === 0
        ) {
            showFeedback(
                feedbackEl,
                'error',
                'Email ini sudah terdaftar. Silakan masuk melalui halaman Login.'
            );
            markFieldInvalid(formEl, 'email');
            return;
        }

        formEl.reset();

        if (data?.session) {
            willRedirect = true;
            showFeedback(
                feedbackEl,
                'success',
                'Registrasi berhasil! Mengalihkan ke halaman Profil...'
            );

            window.setTimeout(() => {
                window.location.replace('Profile.html');
            }, REDIRECT_DELAY_MS);
        } else {
            willRedirect = true;
            try {
                sessionStorage.setItem('teamlab_pending_verify_email', email);
            } catch {
                // Abaikan jika sessionStorage tidak tersedia
            }
            showFeedback(
                feedbackEl,
                'info',
                'Registrasi berhasil! Mengalihkan ke halaman verifikasi kode OTP...'
            );
            window.setTimeout(() => {
                window.location.href = `VerifyEmail.html?email=${encodeURIComponent(email)}`;
            }, REDIRECT_DELAY_MS);
        }
    } catch (err) {
        showFeedback(feedbackEl, 'error', formatSupabaseAuthError(err));
        console.error('[TeamLab Register] Unexpected error saat signUp:', err);
    } finally {
        if (!willRedirect) {
            isSubmitting = false;
            setLoadingState(submitBtn, false);
        }
    }
}

/**
 * Menangani submit form Login ke Supabase Auth (supabase.auth.signInWithPassword).
 * Jika login berhasil, pengguna langsung diarahkan ke Profile.html.
 * @param {SubmitEvent} event
 */
async function handleLoginSubmit(event) {
    event.preventDefault();

    if (isSubmitting) return;

    const formEl = event.currentTarget;
    if (!(formEl instanceof HTMLFormElement)) return;

    const feedbackEl = document.getElementById('login-feedback');
    const submitBtn = document.getElementById('login-submit-btn');

    clearFeedback(feedbackEl);
    clearInvalidStates(formEl);
    const resendWrap = document.getElementById('resend-verification-wrap');
    if (resendWrap) resendWrap.hidden = true;

    const email = (formEl.elements.namedItem('email')?.value || '').trim();
    const password = formEl.elements.namedItem('password')?.value || '';

    const validation = validateLoginInput({ email, password });

    if (!validation.valid) {
        showFeedback(feedbackEl, 'error', validation.message);
        markFieldInvalid(formEl, validation.field);
        return;
    }

    isSubmitting = true;
    let willRedirect = false;
    setLoadingState(submitBtn, true, 'Memproses login...');

    try {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (error) {
            const rawMsg = String(error.message || '').toLowerCase();
            if (error.code === 'email_not_confirmed' || rawMsg.includes('email not confirmed')) {
                showFeedback(
                    feedbackEl,
                    'error',
                    'Email Anda belum diverifikasi. Silakan masukkan kode OTP 6 digit untuk mengaktifkan akun.'
                );
                const goVerifyLink = document.getElementById('go-verify-link');
                if (goVerifyLink) {
                    goVerifyLink.href = `VerifyEmail.html?email=${encodeURIComponent(email)}`;
                }
                if (resendWrap) resendWrap.hidden = false;
                return;
            }
            showFeedback(feedbackEl, 'error', formatSupabaseAuthError(error));
            return;
        }

        if (!data?.session) {
            showFeedback(
                feedbackEl,
                'error',
                'Sesi login tidak ditemukan. Silakan coba masuk kembali.'
            );
            return;
        }

        willRedirect = true;
        showFeedback(
            feedbackEl,
            'success',
            'Login berhasil! Mengalihkan ke halaman Profil...'
        );

        window.setTimeout(() => {
            window.location.href = 'Profile.html';
        }, REDIRECT_DELAY_MS);
    } catch (err) {
        showFeedback(feedbackEl, 'error', formatSupabaseAuthError(err));
        console.error('[TeamLab Login] Unexpected error saat signInWithPassword:', err);
    } finally {
        if (!willRedirect) {
            isSubmitting = false;
            setLoadingState(submitBtn, false);
        }
    }
}

/**
 * Menghapus penanda invalid otomatis saat pengguna memperbaiki nilai input.
 * @param {HTMLFormElement} formEl
 */
function bindClearInvalidOnChange(formEl) {
    const clearTarget = (event) => {
        const target = event.target;
        if (target instanceof HTMLElement && target.classList.contains('input-invalid')) {
            target.classList.remove('input-invalid');
            target.removeAttribute('aria-invalid');
        }
    };

    formEl.addEventListener('input', clearTarget);
    formEl.addEventListener('change', clearTarget);
}

/**
 * Menginisialisasi halaman Register apabila form #register-form tersedia di DOM.
 */
function initRegisterPage() {
    const registerForm = document.getElementById('register-form');
    if (!registerForm) return;

    const studyProgramSelect = document.getElementById('study_program_id');
    const feedbackEl = document.getElementById('register-feedback');

    bindClearInvalidOnChange(registerForm);
    registerForm.addEventListener('submit', handleRegisterSubmit);

    loadActiveStudyPrograms(studyProgramSelect, feedbackEl);
}

/**
 * Menginisialisasi halaman Login apabila form #login-form tersedia di DOM.
 */
function initLoginPage() {
    const loginForm = document.getElementById('login-form');
    if (!loginForm) return;

    bindClearInvalidOnChange(loginForm);
    loginForm.addEventListener('submit', handleLoginSubmit);
}

/**
 * Entry point halaman autentikasi (Register & Login).
 */
function initAuthPages() {
    initPasswordToggles(document);
    initRegisterPage();
    initLoginPage();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuthPages);
} else {
    initAuthPages();
}
