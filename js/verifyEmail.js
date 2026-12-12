/**
 * verifyEmail.js
 * Menangani verifikasi OTP 6 digit melalui Supabase Auth (verifyOtp & resend).
 */

import { supabase } from './supabase.js';

const PENDING_EMAIL_KEY = 'teamlab_pending_verify_email';
let countdownTimer = null;

function showFeedback(el, type, msg) {
    if (!el) return;
    el.textContent = msg;
    el.className = `form-feedback feedback-${type}`;
    el.hidden = false;
}

function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
}

function getTargetEmail() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = (params.get('email') || '').trim();
    if (fromQuery) {
        try {
            sessionStorage.setItem(PENDING_EMAIL_KEY, fromQuery);
        } catch {
            // Abaikan jika sessionStorage tidak tersedia
        }
        return fromQuery;
    }
    try {
        return (sessionStorage.getItem(PENDING_EMAIL_KEY) || '').trim();
    } catch {
        return '';
    }
}

async function initVerifyEmailPage() {
    const form = document.getElementById('verify-otp-form');
    const digits = [...document.querySelectorAll('.otp-digit')];
    const submitBtn = document.getElementById('verify-submit-btn');
    const feedbackEl = document.getElementById('verify-feedback');
    const emailDisplay = document.getElementById('verify-email-display');
    const resendBtn = document.getElementById('resend-otp-btn');
    const countdownEl = document.getElementById('resend-countdown');

    // Jika sudah ada session aktif, langsung arahkan ke Profile.html
    try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.user) {
            window.location.replace('Profile.html');
            return;
        }
    } catch {
        // Lanjutkan ke form verifikasi
    }

    const targetEmail = getTargetEmail();
    if (emailDisplay) {
        emailDisplay.textContent = targetEmail || 'Email tidak ditemukan';
    }

    if (!targetEmail) {
        showFeedback(feedbackEl, 'error', 'Alamat email tidak ditemukan. Silakan daftar atau login kembali.');
        digits.forEach((d) => { d.disabled = true; });
        if (resendBtn) resendBtn.disabled = true;
        return;
    }

    const getOtpCode = () => digits.map((d) => d.value.trim()).join('');
    const syncSubmitState = () => {
        if (submitBtn) submitBtn.disabled = getOtpCode().length !== 6;
    };

    digits.forEach((input, idx) => {
        input.addEventListener('input', () => {
            const cleaned = input.value.replace(/\D/g, '');
            input.value = cleaned.slice(-1);
            if (input.value && idx < digits.length - 1) {
                digits[idx + 1].focus();
            }
            syncSubmitState();
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && !input.value && idx > 0) {
                digits[idx - 1].focus();
            }
        });

        input.addEventListener('paste', (e) => {
            e.preventDefault();
            const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
            if (!pasted) return;
            pasted.split('').forEach((ch, i) => {
                if (digits[i]) digits[i].value = ch;
            });
            const focusIdx = Math.min(pasted.length, digits.length - 1);
            digits[focusIdx].focus();
            syncSubmitState();
        });
    });

    const startCountdown = (seconds = 60) => {
        if (!resendBtn || !countdownEl) return;
        let remaining = seconds;
        resendBtn.disabled = true;
        countdownEl.textContent = `Kirim ulang kode dalam ${formatTime(remaining)}`;
        window.clearInterval(countdownTimer);
        countdownTimer = window.setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
                window.clearInterval(countdownTimer);
                countdownEl.textContent = 'Belum menerima kode?';
                resendBtn.disabled = false;
            } else {
                countdownEl.textContent = `Kirim ulang kode dalam ${formatTime(remaining)}`;
            }
        }, 1000);
    };

    startCountdown(60);

    resendBtn?.addEventListener('click', async () => {
        resendBtn.disabled = true;
        resendBtn.textContent = 'Mengirim...';
        try {
            const { error } = await supabase.auth.resend({
                type: 'signup',
                email: targetEmail,
            });
            if (error) {
                showFeedback(feedbackEl, 'error', error.message || 'Gagal mengirim ulang kode OTP.');
                resendBtn.disabled = false;
                resendBtn.textContent = 'Kirim Ulang Kode';
                return;
            }
            showFeedback(feedbackEl, 'info', `Kode OTP baru telah dikirim ke ${targetEmail}.`);
            resendBtn.textContent = 'Kirim Ulang Kode';
            startCountdown(60);
        } catch (err) {
            showFeedback(feedbackEl, 'error', err?.message || 'Terjadi gangguan saat mengirim ulang kode.');
            resendBtn.disabled = false;
            resendBtn.textContent = 'Kirim Ulang Kode';
        }
    });

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = getOtpCode();
        if (token.length !== 6) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Memverifikasi...';
        if (feedbackEl) feedbackEl.hidden = true;

        try {
            const { data, error } = await supabase.auth.verifyOtp({
                email: targetEmail,
                token,
                type: 'email',
            });

            if (error) {
                showFeedback(feedbackEl, 'error', 'Kode OTP salah atau sudah kedaluwarsa. Silakan periksa kembali.');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Verifikasi';
                return;
            }

            if (!data?.session) {
                const { data: sessionRes } = await supabase.auth.getSession();
                if (!sessionRes?.session) {
                    showFeedback(feedbackEl, 'error', 'Sesi gagal terbentuk setelah verifikasi. Silakan login kembali.');
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Verifikasi';
                    return;
                }
            }

            try {
                sessionStorage.removeItem(PENDING_EMAIL_KEY);
            } catch {
                // Abaikan
            }

            showFeedback(feedbackEl, 'success', 'Email berhasil diverifikasi! Mengalihkan ke halaman Profil...');
            window.setTimeout(() => {
                window.location.replace('Profile.html');
            }, 800);
        } catch (err) {
            showFeedback(feedbackEl, 'error', err?.message || 'Gagal memverifikasi kode OTP.');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Verifikasi';
        }
    });

    digits[0]?.focus();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVerifyEmailPage);
} else {
    initVerifyEmailPage();
}
