/**
 * landing.js
 * Interaksi, navigasi mobile, scroll spy, reveal animation,
 * dan CTA sadar-autentikasi untuk halaman utama TeamLab (index.html).
 */

import { supabase } from './supabase.js';

function initHeaderScroll() {
    const header = document.querySelector('.site-header');
    if (!header) return;

    const updateHeader = () => {
        header.classList.toggle('is-scrolled', window.scrollY > 12);
    };

    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
}

function initMobileNav() {
    const toggleBtn = document.getElementById('nav-toggle');
    const mobileNav = document.getElementById('mobile-nav');
    if (!toggleBtn || !mobileNav) return;

    const setOpen = (open) => {
        mobileNav.classList.toggle('is-open', open);
        mobileNav.setAttribute('aria-hidden', String(!open));
        mobileNav.inert = !open;
        toggleBtn.setAttribute('aria-expanded', String(open));
        toggleBtn.setAttribute('aria-label', open ? 'Tutup menu navigasi' : 'Buka menu navigasi');
    };

    // Inisialisasi state tertutup tanpa menyembunyikan DOM secara mendadak
    setOpen(false);

    toggleBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        const isOpen = mobileNav.classList.contains('is-open');
        setOpen(!isOpen);
    });

    mobileNav.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => setOpen(false));
    });

    document.addEventListener('click', (event) => {
        if (!mobileNav.classList.contains('is-open')) return;
        if (!mobileNav.contains(event.target) && !toggleBtn.contains(event.target)) {
            setOpen(false);
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && mobileNav.classList.contains('is-open')) {
            setOpen(false);
            toggleBtn.focus();
        }
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 900 && mobileNav.classList.contains('is-open')) {
            setOpen(false);
        }
    });
}

function initScrollSpy() {
    const sectionIds = ['beranda', 'cara-kerja', 'fitur', 'tentang'];
    const sections = sectionIds
        .map((id) => document.getElementById(id))
        .filter((el) => el !== null);

    if (sections.length === 0) return;

    const allNavLinks = document.querySelectorAll('.nav-link, .mobile-nav-link');

    const setActiveLink = (id) => {
        allNavLinks.forEach((link) => {
            const href = link.getAttribute('href');
            link.classList.toggle('active', href === `#${id}`);
        });
    };

    if (!('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    setActiveLink(entry.target.id);
                }
            });
        },
        {
            rootMargin: '-35% 0px -55% 0px',
            threshold: 0,
        }
    );

    sections.forEach((section) => observer.observe(section));
}

function initRevealAnimations() {
    const revealEls = document.querySelectorAll('.reveal');
    if (revealEls.length === 0) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
        revealEls.forEach((el) => el.classList.add('is-visible'));
        return;
    }

    document.documentElement.classList.add('js-ready');

    const observer = new IntersectionObserver(
        (entries, obs) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    obs.unobserve(entry.target);
                }
            });
        },
        {
            rootMargin: '0px 0px -60px 0px',
            threshold: 0.08,
        }
    );

    revealEls.forEach((el) => observer.observe(el));
}

async function initAuthAwareCta() {
    const primaryCta = document.getElementById('hero-primary-cta');
    if (!primaryCta) return;

    try {
        const { data, error } = await supabase.auth.getSession();
        if (!error && data?.session) {
            primaryCta.setAttribute('href', 'Explore%20Teams/ExploreTeams.html');
        }
    } catch {
        // Tetap gunakan fallback default ke Auth/Register.html jika pengecekan sesi gagal.
    }
}

function initLegalDialog() {
    const dialog = document.getElementById('legal-dialog');
    const titleEl = document.getElementById('legal-dialog-title');
    const bodyEl = document.getElementById('legal-dialog-body');
    const closeBtn = document.getElementById('legal-dialog-close');
    const triggers = document.querySelectorAll('[data-legal]');

    if (!dialog || !titleEl || !bodyEl || triggers.length === 0) return;

    const legalContent = {
        privacy: {
            title: 'Kebijakan Privasi TeamLab',
            body: 'TeamLab mengumpulkan informasi profil mahasiswa (nama, universitas, program studi, dan daftar skill) semata-mata untuk memfasilitasi pembentukan tim kompetisi dan kolaborasi akademik. Data Anda tidak diperjualbelikan kepada pihak ketiga.',
        },
        terms: {
            title: 'Syarat & Ketentuan TeamLab',
            body: 'Pengguna diharapkan menggunakan data akademik dan informasi skill yang akurat, menjaga etika komunikasi antar mahasiswa, serta menggunakan platform TeamLab untuk tujuan kolaborasi, proyek, dan kompetisi secara positif.',
        },
    };

    triggers.forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-legal');
            const content = legalContent[key];
            if (!content) return;

            titleEl.textContent = content.title;
            bodyEl.textContent = content.body;
            if (typeof dialog.showModal === 'function') {
                dialog.showModal();
            }
        });
    });

    if (closeBtn) {
        closeBtn.addEventListener('click', () => dialog.close());
    }

    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) {
            dialog.close();
        }
    });
}

function initLandingPage() {
    initHeaderScroll();
    initMobileNav();
    initScrollSpy();
    initRevealAnimations();
    initAuthAwareCta();
    initLegalDialog();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLandingPage);
} else {
    initLandingPage();
}
