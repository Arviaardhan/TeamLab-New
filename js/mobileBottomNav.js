/**
 * mobileBottomNav.js
 * Komponen bersama Bottom Navigation Bar untuk mode mobile (max-width: 767px).
 * Desktop (min-width: 768px) tetap menggunakan navbar horizontal masing-masing halaman.
 */

import { supabase } from './supabase.js';
import { getLanguage, setLanguage, initI18n } from './i18n.js';

const NAV_ICONS = {
    home: '<svg class="tl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    explore: '<svg class="tl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    talent: '<svg class="tl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    create: '<svg class="tl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>',
    dashboard: '<svg class="tl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>',
    profile: '<svg class="tl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>',
};

function getPathPrefix() {
    const path = decodeURIComponent(window.location.pathname || '').toLowerCase();
    const subfolders = ['/explore teams/', '/create team/', '/auth/', '/dashboard/', '/talent/', '/team management/'];
    return subfolders.some((dir) => path.includes(dir)) ? '../' : '';
}

function detectActiveKey() {
    const path = decodeURIComponent(window.location.pathname || '').toLowerCase();
    if (path.includes('exploreteams.html') || path.includes('teamdetail.html')) return 'explore';
    if (path.includes('talent.html') || path.includes('talentprofile.html')) return 'talent';
    if (path.includes('createteam.html')) return 'create';
    if (path.includes('dashboard.html') || path.includes('teammanagement.html')) return 'dashboard';
    if (path.includes('profile.html')) return 'profile';
    return 'home';
}

function ensureBottomNavStyles() {
    if (document.getElementById('teamlab-mobile-bottom-nav-style')) return;

    const style = document.createElement('style');
    style.id = 'teamlab-mobile-bottom-nav-style';
    style.textContent = `
        .site-header .nav-links .nav-link {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .site-header .nav-links .nav-link .tl-nav-icon {
            width: 16px;
            height: 16px;
            flex-shrink: 0;
        }
        .tl-lang-dd {
            position: relative;
            flex-shrink: 0;
            z-index: 140;
        }
        .tl-lang-trigger {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            height: 36px;
            padding: 0 12px;
            border: 1px solid #E2E8F0;
            border-radius: 999px;
            background: #FFFFFF;
            color: #0F172A;
            font-size: 0.78rem;
            font-weight: 700;
            letter-spacing: 0.02em;
            cursor: pointer;
            transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
        }
        .tl-lang-trigger:hover {
            border-color: #CBD5E1;
            background: #F8FAFC;
        }
        .tl-lang-dd.is-open .tl-lang-trigger {
            border-color: #0F766E;
            box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.12);
        }
        .tl-lang-globe {
            width: 15px;
            height: 15px;
            color: #0F766E;
            flex-shrink: 0;
        }
        .tl-lang-chevron {
            width: 14px;
            height: 14px;
            color: #64748B;
            transition: transform 0.18s ease;
            flex-shrink: 0;
        }
        .tl-lang-dd.is-open .tl-lang-chevron {
            transform: rotate(180deg);
            color: #0F766E;
        }
        .tl-lang-menu {
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            min-width: 196px;
            padding: 6px;
            background: #FFFFFF;
            border: 1px solid #E2E8F0;
            border-radius: 12px;
            box-shadow: 0 14px 32px -8px rgba(15, 23, 42, 0.18);
            z-index: 220;
            display: flex;
            flex-direction: column;
            gap: 2px;
            animation: tlLangFadeIn 0.15s ease-out;
        }
        .tl-lang-menu[hidden] {
            display: none;
        }
        @keyframes tlLangFadeIn {
            from { opacity: 0; transform: translateY(-4px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .tl-lang-option {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 8px 10px;
            border: none;
            border-radius: 8px;
            background: transparent;
            color: #1E293B;
            font-size: 0.82rem;
            font-weight: 500;
            cursor: pointer;
            text-align: left;
            transition: background 0.12s ease, color 0.12s ease;
        }
        .tl-lang-option:hover {
            background: #F1F5F9;
        }
        .tl-lang-option.is-active {
            background: #F0FDFA;
            color: #0F766E;
            font-weight: 700;
        }
        .tl-lang-option-check {
            width: 15px;
            height: 15px;
            color: #0F766E;
            opacity: 0;
            flex-shrink: 0;
        }
        .tl-lang-option.is-active .tl-lang-option-check {
            opacity: 1;
        }
        .tl-bottom-nav {
            display: none;
        }
        @media (max-width: 767px) {
            .site-header {
                display: none !important;
            }
            body {
                padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px)) !important;
            }
            .tl-bottom-nav {
                display: block;
                position: fixed;
                left: 0;
                right: 0;
                bottom: 0;
                z-index: 170;
                background: #FFFFFF;
                border-top: 1px solid #E2E8F0;
                box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.06);
                padding-bottom: env(safe-area-inset-bottom, 0px);
                font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
            }
            .tl-bottom-nav-list {
                display: grid;
                grid-template-columns: repeat(5, minmax(0, 1fr));
                height: 66px;
                margin: 0;
                padding: 0;
                list-style: none;
            }
            .tl-bottom-nav-item {
                position: relative;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 4px;
                color: #64748B;
                text-decoration: none;
                font-size: 11px;
                font-weight: 500;
                line-height: 1.1;
                transition: color 0.2s ease, transform 0.2s ease;
                -webkit-tap-highlight-color: transparent;
            }
            .tl-bottom-nav-item svg {
                width: 22px;
                height: 22px;
                flex-shrink: 0;
                transition: transform 0.2s ease;
            }
            .tl-bottom-nav-item.is-active {
                color: #0F766E;
                font-weight: 600;
            }
            .tl-bottom-nav-item.is-active svg {
                transform: translateY(-1px);
            }
            .tl-bottom-nav-item.is-active::before {
                content: '';
                position: absolute;
                top: 0;
                width: 28px;
                height: 3px;
                border-radius: 0 0 3px 3px;
                background: #0F766E;
            }
        }
    `;
    document.head.appendChild(style);
}

function enhanceDesktopNavbar(prefix, activeKey) {
    const navLinks = document.querySelector('.site-header .nav-links');
    if (!navLinks) return;

    const links = Array.from(navLinks.querySelectorAll('.nav-link'));
    const isLandingPage = links.length > 0 && links.every((a) => (a.getAttribute('href') || '').startsWith('#'));
    if (isLandingPage) return;

    const hasTalent = links.some((a) => (a.getAttribute('href') || '').toLowerCase().includes('talent.html'));
    if (!hasTalent) {
        const talentLink = document.createElement('a');
        talentLink.href = `${prefix}Talent/Talent.html`;
        talentLink.className = `nav-link${activeKey === 'talent' ? ' active' : ''}`;
        if (activeKey === 'talent') talentLink.setAttribute('aria-current', 'page');
        talentLink.textContent = 'Talent';

        const exploreLink = links.find((a) => (a.getAttribute('href') || '').toLowerCase().includes('exploreteams.html'));
        if (exploreLink && exploreLink.nextSibling) {
            navLinks.insertBefore(talentLink, exploreLink.nextSibling);
        } else if (exploreLink) {
            navLinks.appendChild(talentLink);
        } else {
            navLinks.prepend(talentLink);
        }
    }

    navLinks.querySelectorAll('.nav-link').forEach((link) => {
        if (link.querySelector('.tl-nav-icon')) return;
        const href = (link.getAttribute('href') || '').toLowerCase();
        const text = (link.textContent || '').trim().toLowerCase();

        let iconKey = null;
        if (href.includes('index.html') || text === 'home' || text === 'beranda') iconKey = 'home';
        else if (href.includes('exploreteams.html') || text === 'explore') iconKey = 'explore';
        else if (href.includes('talent.html') || text === 'talent') iconKey = 'talent';
        else if (href.includes('createteam.html') || text.includes('create')) iconKey = 'create';
        else if (href.includes('dashboard.html') || text === 'dashboard') iconKey = 'dashboard';
        else if (href.includes('profile.html') || text === 'profile') iconKey = 'profile';

        if (iconKey && NAV_ICONS[iconKey]) {
            link.insertAdjacentHTML('afterbegin', NAV_ICONS[iconKey]);
        }
    });
}

function injectLanguageSwitcher() {
    const headerContainer = document.querySelector('.site-header .nav-container, .site-header .navbar');
    if (!headerContainer || headerContainer.querySelector('.tl-lang-dd')) return;

    const dd = document.createElement('div');
    dd.className = 'tl-lang-dd';

    const renderState = (lang) => {
        const code = lang === 'en' ? 'EN' : 'ID';
        const codeEl = dd.querySelector('.tl-lang-code');
        if (codeEl) codeEl.textContent = code;
        dd.querySelectorAll('.tl-lang-option').forEach((btn) => {
            const active = btn.getAttribute('data-lang') === lang;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-checked', String(active));
        });
    };

    const currentLang = getLanguage();
    dd.innerHTML = `
        <button type="button" class="tl-lang-trigger" aria-haspopup="menu" aria-expanded="false" aria-label="Change language">
            <svg class="tl-lang-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
            <span class="tl-lang-code">${currentLang === 'en' ? 'EN' : 'ID'}</span>
            <svg class="tl-lang-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
        <div class="tl-lang-menu" role="menu" hidden>
            <button type="button" class="tl-lang-option${currentLang === 'id' ? ' is-active' : ''}" data-lang="id" role="menuitemradio" aria-checked="${currentLang === 'id'}">
                <span>Bahasa Indonesia (ID)</span>
                <svg class="tl-lang-option-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <button type="button" class="tl-lang-option${currentLang === 'en' ? ' is-active' : ''}" data-lang="en" role="menuitemradio" aria-checked="${currentLang === 'en'}">
                <span>English (EN)</span>
                <svg class="tl-lang-option-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
        </div>
    `;

    const trigger = dd.querySelector('.tl-lang-trigger');
    const menu = dd.querySelector('.tl-lang-menu');

    const closeMenu = () => {
        dd.classList.remove('is-open');
        trigger?.setAttribute('aria-expanded', 'false');
        if (menu) menu.hidden = true;
    };

    trigger?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !dd.classList.contains('is-open');
        if (willOpen) {
            dd.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            if (menu) menu.hidden = false;
        } else {
            closeMenu();
        }
    });

    dd.querySelectorAll('.tl-lang-option').forEach((btn) => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const chosen = btn.getAttribute('data-lang');
            if (chosen) {
                setLanguage(chosen);
                renderState(chosen);
            }
            closeMenu();
        });
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.tl-lang-dd')) closeMenu();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeMenu();
    });
    window.addEventListener('teamlab:languagechange', (e) => {
        if (e.detail?.lang) renderState(e.detail.lang);
    });

    const navToggle = headerContainer.querySelector('#nav-toggle');
    if (navToggle) {
        headerContainer.insertBefore(dd, navToggle);
    } else {
        headerContainer.appendChild(dd);
    }
}

export async function initMobileBottomNav() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('tl-mobile-bottom-nav')) return;

    ensureBottomNavStyles();

    const prefix = getPathPrefix();
    const activeKey = detectActiveKey();

    enhanceDesktopNavbar(prefix, activeKey);
    injectLanguageSwitcher();
    initI18n();

    let isLoggedIn = false;
    try {
        const { data, error } = await supabase.auth.getSession();
        isLoggedIn = Boolean(!error && data?.session?.user);
    } catch {
        isLoggedIn = false;
    }

    const items = [
        ...(!isLoggedIn
            ? [{
                key: 'home',
                label: 'Home',
                href: `${prefix}index.html`,
                icon: NAV_ICONS.home,
            }]
            : []),
        {
            key: 'explore',
            label: 'Explore',
            href: `${prefix}Explore%20Teams/ExploreTeams.html`,
            icon: NAV_ICONS.explore,
        },
        {
            key: 'talent',
            label: 'Talent',
            href: `${prefix}Talent/Talent.html`,
            icon: NAV_ICONS.talent,
        },
        {
            key: 'create',
            label: 'Create',
            href: isLoggedIn ? `${prefix}Create%20Team/CreateTeam.html` : `${prefix}Auth/Login.html`,
            icon: NAV_ICONS.create,
        },
        {
            key: 'dashboard',
            label: 'Dashboard',
            href: isLoggedIn ? `${prefix}Dashboard/Dashboard.html` : `${prefix}Auth/Login.html`,
            icon: NAV_ICONS.dashboard,
        },
        {
            key: 'profile',
            label: 'Profile',
            href: isLoggedIn ? `${prefix}Auth/Profile.html` : `${prefix}Auth/Login.html`,
            icon: NAV_ICONS.profile,
        },
    ];

    const nav = document.createElement('nav');
    nav.id = 'tl-mobile-bottom-nav';
    nav.className = 'tl-bottom-nav';
    nav.setAttribute('aria-label', 'Navigasi utama mobile');

    nav.innerHTML = `
        <div class="tl-bottom-nav-list" style="grid-template-columns: repeat(${items.length}, minmax(0, 1fr));">
            ${items.map((item) => `
                <a href="${item.href}" class="tl-bottom-nav-item${item.key === activeKey ? ' is-active' : ''}"${item.key === activeKey ? ' aria-current="page"' : ''}>
                    ${item.icon}
                    <span>${item.label}</span>
                </a>
            `).join('')}
        </div>
    `;

    document.body.appendChild(nav);
}
