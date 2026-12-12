/**
 * logoutModal.js
 * Popup konfirmasi logout terpusat untuk halaman terautentikasi TeamLab.
 */

function ensureLogoutModalStyles() {
    if (document.getElementById('teamlab-logout-modal-style')) return;

    const style = document.createElement('style');
    style.id = 'teamlab-logout-modal-style';
    style.textContent = `
        .tl-logout-backdrop {
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.5);
            backdrop-filter: blur(2px);
            z-index: 9998;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 16px;
        }
        .tl-logout-backdrop[hidden] {
            display: none;
        }
        .tl-logout-modal {
            width: min(420px, 100%);
            background: #FFFFFF;
            border: 1px solid #E2E8F0;
            border-radius: 16px;
            padding: 28px 24px 24px;
            box-shadow: 0 24px 48px -12px rgba(15, 23, 42, 0.25);
            text-align: center;
            font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
        }
        .tl-logout-icon {
            width: 52px;
            height: 52px;
            margin: 0 auto 14px;
            border-radius: 50%;
            background: #FEF2F2;
            color: #DC2626;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .tl-logout-modal h3 {
            font-size: 18px;
            font-weight: 700;
            color: #0F172A;
            margin: 0 0 8px;
        }
        .tl-logout-modal p {
            font-size: 14px;
            color: #64748B;
            line-height: 1.55;
            margin: 0 0 22px;
        }
        .tl-logout-actions {
            display: flex;
            gap: 10px;
        }
        .tl-logout-actions button {
            flex: 1;
            min-height: 42px;
            padding: 10px 16px;
            border-radius: 8px;
            font-family: inherit;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .tl-logout-actions button:disabled {
            opacity: 0.65;
            cursor: not-allowed;
        }
        .tl-btn-cancel {
            background: #FFFFFF;
            border: 1px solid #E2E8F0;
            color: #1E293B;
        }
        .tl-btn-cancel:hover:not(:disabled) {
            background: #F1F5F9;
        }
        .tl-btn-confirm {
            background: #DC2626;
            border: 1px solid #DC2626;
            color: #FFFFFF;
        }
        .tl-btn-confirm:hover:not(:disabled) {
            background: #B91C1C;
            border-color: #B91C1C;
        }
    `;
    document.head.appendChild(style);
}

function getOrCreateLogoutModal() {
    let backdrop = document.getElementById('tl-logout-backdrop');
    if (backdrop) return backdrop;

    ensureLogoutModalStyles();

    backdrop = document.createElement('div');
    backdrop.id = 'tl-logout-backdrop';
    backdrop.className = 'tl-logout-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
        <div class="tl-logout-modal" role="dialog" aria-modal="true" aria-labelledby="tl-logout-title">
            <div class="tl-logout-icon" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                    <polyline points="16 17 21 12 16 7"></polyline>
                    <line x1="21" y1="12" x2="9" y2="12"></line>
                </svg>
            </div>
            <h3 id="tl-logout-title">Konfirmasi Logout</h3>
            <p>Apakah kamu yakin ingin keluar dari akun TeamLab? Kamu perlu login kembali untuk mengakses tim dan profilmu.</p>
            <div class="tl-logout-actions">
                <button type="button" id="tl-logout-cancel" class="tl-btn-cancel">Batal</button>
                <button type="button" id="tl-logout-confirm" class="tl-btn-confirm">Ya, Logout</button>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);
    return backdrop;
}

export function initLogoutButtons(supabase, redirectUrl = '../index.html') {
    const buttons = document.querySelectorAll('[data-logout-btn]');
    if (buttons.length === 0) return;

    const backdrop = getOrCreateLogoutModal();
    const cancelBtn = document.getElementById('tl-logout-cancel');
    const confirmBtn = document.getElementById('tl-logout-confirm');

    const setModalOpen = (open) => {
        backdrop.hidden = !open;
        document.documentElement.style.overflow = open ? 'hidden' : '';
        document.body.style.overflow = open ? 'hidden' : '';
        if (open) cancelBtn?.focus();
    };

    buttons.forEach((btn) => {
        if (btn.dataset.logoutBound === 'true') return;
        btn.dataset.logoutBound = 'true';
        btn.addEventListener('click', () => setModalOpen(true));
    });

    if (backdrop.dataset.modalBound !== 'true') {
        backdrop.dataset.modalBound = 'true';

        cancelBtn?.addEventListener('click', () => setModalOpen(false));
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop && !confirmBtn?.disabled) setModalOpen(false);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !backdrop.hidden && !confirmBtn?.disabled) {
                setModalOpen(false);
            }
        });

        confirmBtn?.addEventListener('click', async () => {
            confirmBtn.disabled = true;
            if (cancelBtn) cancelBtn.disabled = true;
            confirmBtn.textContent = 'Keluar...';
            try {
                await supabase.auth.signOut();
            } finally {
                window.location.replace(redirectUrl);
            }
        });
    }
}
