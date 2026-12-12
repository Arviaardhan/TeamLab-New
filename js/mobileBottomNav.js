/**
 * mobileBottomNav.js
 * Komponen bersama Bottom Navigation Bar untuk mode mobile (max-width: 767px).
 * Desktop (min-width: 768px) tetap menggunakan navbar horizontal masing-masing halaman.
 */

import { supabase } from './supabase.js';

function getPathPrefix() {
    const path = decodeURIComponent(window.location.pathname || '').toLowerCase();
    const subfolders = ['/explore teams/', '/create team/', '/auth/', '/dashboard/', '/talent/'];
    return subfolders.some((dir) => path.includes(dir)) ? '../' : '';
}

function detectActiveKey() {
    const path = decodeURIComponent(window.location.pathname || '').toLowerCase();
    if (path.includes('exploreteams.html') || path.includes('teamdetail.html')) return 'explore';
    if (path.includes('talent.html') || path.includes('talentprofile.html')) return 'talent';
    if (path.includes('createteam.html')) return 'create';
    if (path.includes('profile.html')) return 'profile';
    return 'home';
}

function ensureBottomNavStyles() {
    if (document.getElementById('teamlab-mobile-bottom-nav-style')) return;

    const style = document.createElement('style');
    style.id = 'teamlab-mobile-bottom-nav-style';
    style.textContent = `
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

export async function initMobileBottomNav() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('tl-mobile-bottom-nav')) return;

    ensureBottomNavStyles();

    const prefix = getPathPrefix();
    const activeKey = detectActiveKey();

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
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
            }]
            : []),
        {
            key: 'explore',
            label: 'Explore',
            href: `${prefix}Explore%20Teams/ExploreTeams.html`,
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
        },
        {
            key: 'talent',
            label: 'Talent',
            href: `${prefix}Talent/Talent.html`,
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        },
        {
            key: 'create',
            label: 'Create',
            href: isLoggedIn ? `${prefix}Create%20Team/CreateTeam.html` : `${prefix}Auth/Login.html`,
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>',
        },
        {
            key: 'profile',
            label: 'Profile',
            href: isLoggedIn ? `${prefix}Auth/Profile.html` : `${prefix}Auth/Login.html`,
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>',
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
