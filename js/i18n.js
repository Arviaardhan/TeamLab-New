/**
 * i18n.js
 * Sistem internasionalisasi terpusat berbasis translation key untuk TeamLab (ID & EN).
 * - Mendukung t(key, params), data-i18n, data-i18n-placeholder, data-i18n-title.
 * - Mendukung translateRpcError(err) untuk memetakan error RPC/Postgres ke ID/EN.
 * - Persistensi di localStorage ('teamlab_lang', default 'id').
 */

const STORAGE_KEY = 'teamlab_lang';
const SUPPORTED_LANGS = ['id', 'en'];

export const TRANSLATIONS = {
    id: {
        // Navbar & Common
        'nav.home': 'Beranda',
        'nav.explore': 'Explore',
        'nav.talent': 'Talent',
        'nav.create': 'Buat Tim',
        'nav.dashboard': 'Dashboard',
        'nav.profile': 'Profil',
        'common.back_dashboard': '← Kembali ke Dashboard',
        'common.back_explore': '← Kembali ke Explore Teams',
        'common.back_talent': '← Kembali ke Explore Talent',
        'common.save': 'Simpan Perubahan',
        'common.cancel': 'Batal',
        'common.close': 'Tutup',
        'common.delete': 'Hapus',
        'common.edit': 'Edit',
        'common.logout': 'Logout',
        'common.loading': 'Memuat...',
        'common.member_view': 'Member View (Read Only)',
        'common.open_whatsapp': 'Buka Grup WhatsApp Tim ↗',

        // Explore Teams
        'explore.title': 'Jelajahi Tim',
        'explore.description': 'Temukan tim kompetisi yang sedang mencari anggota sesuai skill dan minatmu.',
        'explore.searchPlaceholder': 'Cari nama kompetisi, tim, atau kategori...',
        'explore.teamsFound': '{count} tim ditemukan',
        'explore.noTeams': 'Tidak ada tim ditemukan',
        'explore.filters': 'Filter',
        'explore.apply': 'Kirim Lamaran',

        // Explore Talent
        'talent.title': 'Jelajahi Talenta',
        'talent.description': 'Temukan mahasiswa berbakat untuk membangun tim kompetisi.',
        'talent.searchPlaceholder': 'Cari nama mahasiswa atau skill (mis. React, Figma, Python)...',
        'talent.invite': 'Undang ke Tim',
        'talent.viewProfile': 'Lihat Profil',
        'talent.count': '{count} Talent Tersedia',

        // Create Team
        'create.title': 'Buat Tim Anda',
        'create.subtitle': 'Bangun tim dan temukan kolaborator yang tepat untuk kompetisimu.',
        'create.step1': 'Kompetisi',
        'create.step2': 'Detail',
        'create.step3': 'Peran',
        'create.step4': 'Tinjauan',

        // Status
        'status.open': 'Open',
        'status.closed': 'Closed',
        'status.completed': 'Completed',

        // Error mapping
        'error.authRequired': 'Silakan masuk terlebih dahulu untuk melanjutkan.',
        'error.forbidden': 'Anda tidak memiliki izin untuk melakukan aksi ini.',
        'error.duplicate': 'Data sudah ada atau aksi ini sudah pernah dilakukan.',
        'error.notFound': 'Data tidak ditemukan.',
        'error.invalidInput': 'Input tidak valid. Silakan periksa kembali data Anda.',
        'error.generic': 'Terjadi kesalahan. Silakan coba lagi.',
    },
    en: {
        // Navbar & Common
        'nav.home': 'Home',
        'nav.explore': 'Explore',
        'nav.talent': 'Talent',
        'nav.create': 'Create Team',
        'nav.dashboard': 'Dashboard',
        'nav.profile': 'Profile',
        'common.back_dashboard': '← Back to Dashboard',
        'common.back_explore': '← Back to Explore Teams',
        'common.back_talent': '← Back to Explore Talent',
        'common.save': 'Save Changes',
        'common.cancel': 'Cancel',
        'common.close': 'Close',
        'common.delete': 'Delete',
        'common.edit': 'Edit',
        'common.logout': 'Logout',
        'common.loading': 'Loading...',
        'common.member_view': 'Member View (Read Only)',
        'common.open_whatsapp': 'Open Team WhatsApp Group ↗',

        // Explore Teams
        'explore.title': 'Explore Teams',
        'explore.description': 'Find competition teams looking for members with skills and interests that match yours.',
        'explore.searchPlaceholder': 'Search competition name, team, or category...',
        'explore.teamsFound': '{count} teams found',
        'explore.noTeams': 'No teams found',
        'explore.filters': 'Filters',
        'explore.apply': 'Apply',

        // Explore Talent
        'talent.title': 'Explore Talent',
        'talent.description': 'Discover talented students to build your competition team.',
        'talent.searchPlaceholder': 'Search student name or skill (e.g. React, Figma, Python)...',
        'talent.invite': 'Invite to Team',
        'talent.viewProfile': 'View Profile',
        'talent.count': '{count} Talents Available',

        // Create Team
        'create.title': 'Create Your Team',
        'create.subtitle': 'Build your team and find the right collaborators for your competition.',
        'create.step1': 'Competition',
        'create.step2': 'Details',
        'create.step3': 'Roles',
        'create.step4': 'Review',

        // Status
        'status.open': 'Open',
        'status.closed': 'Closed',
        'status.completed': 'Completed',

        // Error mapping
        'error.authRequired': 'Please log in first to continue.',
        'error.forbidden': 'You do not have permission to perform this action.',
        'error.duplicate': 'This record already exists or the action was already performed.',
        'error.notFound': 'Record not found.',
        'error.invalidInput': 'Invalid input. Please check your entries.',
        'error.generic': 'Something went wrong. Please try again.',
    },
};

// Backward-compatible bidirectional UI phrase map for legacy static HTML nodes without data-i18n
const PHRASE_MAP_ID_TO_EN = new Map([
    ['Tentang Proyek Ini', 'About This Project'],
    ['Tim Saat Ini', 'Current Team'],
    ['Tujuan Tim', 'Team Goals'],
    ['Posisi yang Dibuka', 'Open Roles'],
    ['Informasi Singkat', 'Quick Info'],
    ['Sumber Daya Kompetisi', 'Competition Resources'],
    ['Informasi Batas Waktu', 'Deadline Information'],
    ['Batas Waktu Lamaran', 'Application Deadline'],
    ['Batas Waktu Kompetisi', 'Competition Deadline'],
    ['Ukuran Tim', 'Team Size'],
    ['Kategori', 'Category'],
    ['Kampus', 'Campus'],
    ['Tautan Kompetisi', 'Competition Link'],
    ['Buka Panduan', 'Open Guidebook'],
    ['Gabung Tim', 'Join Team'],
    ['Kembali ke Explore', 'Back to Explore'],
    ['Informasi Tim', 'Team Information'],
    ['Anggota Tim', 'Team Members'],
    ['Posisi & Keahlian', 'Positions & Skills'],
    ['Rekrutmen', 'Recruitment'],
    ['Pengaturan', 'Settings'],
    ['Permintaan Kandidat', 'Candidate Requests'],
    ['Kumpulan Kandidat', 'Candidate Pool'],
    ['Draft Komposisi Tim', 'Draft Team Composition'],
    ['Finalisasi Rekrutmen', 'Finalize Recruitment'],
    ['Cara Kerja Rekrutmen', 'How Recruitment Works'],
    ['Zona Berbahaya', 'Danger Zone'],
    ['Tim Saya', 'My Teams'],
    ['Permintaan Tertunda', 'Pending Requests'],
    ['Tim yang Diikuti', "Teams I'm In"],
    ['Notifikasi', 'Notifications'],
    ['Permintaan Bergabung', 'Join Requests'],
    ['Jelajahi Tim', 'Explore Teams'],
    ['Temukan tim kompetisi yang sedang mencari anggota sesuai skill dan minatmu.', 'Find competition teams looking for members with skills and interests that match yours.'],
    ['Filter Tim', 'Filter Teams'],
    ['Buat Tim Anda', 'Create Your Team'],
    ['Detail Proyek', 'Project Details'],
    ['Kompetisi', 'Competition'],
    ['Detail', 'Details'],
    ['Peran', 'Roles'],
    ['Tinjauan', 'Review'],
    ['Profil Saya', 'My Profile'],
    ['Tentang', 'About'],
    ['Keahlian', 'Skills & Expertise'],
    ['Tautan Portofolio', 'Portfolio Links'],
    ['Portofolio Pribadi', 'Personal Portfolio'],
    ['Tim & Proyek', 'Teams & Projects'],
    ['Proyek & Portofolio', 'Projects & Portfolio'],
    ['Proyek', 'Projects'],
    ['Pengaturan Akun', 'Account Settings'],
    ['Hasil & Pencapaian Kompetisi', 'Competition Achievements'],
    ['Edit Profil', 'Edit Profile'],
    ['Tim', 'Teams'],
    ['Kemenangan', 'Wins'],
    ['Jelajahi Talenta', 'Explore Talent'],
    ['Lihat Profil', 'View Profile'],
    ['Undang ke Tim', 'Invite to Team'],
    ['Beranda', 'Home'],
    ['Cara Kerja', 'How It Works'],
    ['Fitur', 'Features'],
    ['Masuk', 'Log In'],
    ['Daftar Sekarang', 'Sign Up Now'],
    ['Buat Tim', 'Create Team'],
    ['Profil', 'Profile'],
    ['← Kembali ke Dashboard', '← Back to Dashboard'],
    ['← Kembali ke Explore', '← Back to Explore'],
    ['← Kembali ke Explore Teams', '← Back to Explore Teams'],
    ['← Kembali ke Explore Talent', '← Back to Explore Talent'],
    ['Lihat Detail Tim ↗', 'View Team Detail ↗'],
    ['Lihat Detail Tim', 'View Team Detail'],
    ['Lihat Detail', 'View Detail'],
    ['Simpan Perubahan', 'Save Changes'],
    ['Batal', 'Cancel'],
    ['Hapus', 'Delete'],
    ['Simpan Status', 'Save Status'],
    ['Simpan Pencapaian', 'Save Achievement'],
    ['Hapus Tim', 'Delete Team'],
    ['Jurusan', 'Major'],
    ['Universitas', 'University'],
    ['Semua Jurusan', 'All Majors'],
    ['Semua Universitas', 'All Universities'],
    ['Semua Skill', 'All Skills'],
    ['Hapus Semua', 'Clear All'],
    ['Terapkan', 'Apply'],
    ['Muat Lebih Banyak', 'Load More'],
    ['Kirim Undangan', 'Send Invitation'],
    ['Peran Utama', 'Primary Role'],
    ['Fokus Keahlian', 'Skill Focus'],
    ['Belum diisi', 'Not set'],
    ['Tandai Semua Dibaca', 'Mark All Read'],
]);

const PHRASE_MAP_EN_TO_ID = new Map(
    Array.from(PHRASE_MAP_ID_TO_EN.entries()).map(([idText, enText]) => [enText, idText]),
);

const PLACEHOLDER_MAP_ID_TO_EN = new Map([
    ['Cari nama kompetisi, tim, atau kategori...', 'Search competition name, team, or category...'],
    ['Cari nama mahasiswa atau skill (mis. React, Figma, Python)...', 'Search student name or skill (e.g. React, Figma, Python)...'],
    ['Cari jurusan...', 'Search major...'],
    ['Cari universitas...', 'Search university...'],
    ['Cari skill...', 'Search skills...'],
    ['Cari kandidat berdasarkan nama...', 'Search candidate by name...'],
]);

const PLACEHOLDER_MAP_EN_TO_ID = new Map(
    Array.from(PLACEHOLDER_MAP_ID_TO_EN.entries()).map(([idText, enText]) => [enText, idText]),
);

export function getLanguage() {
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
    } catch {
        // ignore storage errors
    }
    return 'id';
}

export function t(key, params = null) {
    const lang = getLanguage();
    let str = TRANSLATIONS[lang]?.[key] || TRANSLATIONS.id?.[key] || key;
    if (params && typeof params === 'object') {
        Object.entries(params).forEach(([k, v]) => {
            str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v ?? ''));
        });
    }
    return str;
}

export function translateRpcError(err) {
    const code = String(err?.code || '');
    if (code === '42501') return t('error.forbidden');
    if (code === '23505') return t('error.duplicate');
    if (code === 'P0002') return t('error.notFound');
    if (code === '22023') return err?.message || t('error.invalidInput');
    return err?.message || t('error.generic');
}

function translateDynamicPattern(text, lang) {
    const mId = text.match(/^(\d+)\s+tim ditemukan$/i);
    if (mId && lang === 'en') return t('explore.teamsFound', { count: mId[1] });
    const mEn = text.match(/^(\d+)\s+teams? found$/i);
    if (mEn && lang === 'id') return t('explore.teamsFound', { count: mEn[1] });

    const tId = text.match(/^(\d+)\s+Talent Tersedia$/i);
    if (tId && lang === 'en') return t('talent.count', { count: tId[1] });
    const tEn = text.match(/^(\d+)\s+Talents? Available$/i);
    if (tEn && lang === 'id') return t('talent.count', { count: tEn[1] });

    return null;
}

function translateNodeTree(root, lang) {
    if (!root) return;
    const phraseMap = lang === 'en' ? PHRASE_MAP_ID_TO_EN : PHRASE_MAP_EN_TO_ID;
    const phMap = lang === 'en' ? PLACEHOLDER_MAP_ID_TO_EN : PLACEHOLDER_MAP_EN_TO_ID;

    if (root.querySelectorAll) {
        root.querySelectorAll('[data-i18n]').forEach((el) => {
            const key = el.getAttribute('data-i18n');
            if (key) el.textContent = t(key);
        });
        root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
            const key = el.getAttribute('data-i18n-placeholder');
            if (key && 'placeholder' in el) el.placeholder = t(key);
        });
        root.querySelectorAll('[data-i18n-title]').forEach((el) => {
            const key = el.getAttribute('data-i18n-title');
            if (key) el.setAttribute('title', t(key));
        });
        root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
            if (el.hasAttribute('data-i18n-placeholder')) return;
            const current = el.getAttribute('placeholder') || '';
            const mapped = phMap.get(current);
            if (mapped) el.setAttribute('placeholder', mapped);
        });
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        const parentEl = node.parentElement;
        if (!parentEl || parentEl.hasAttribute('data-i18n')) continue;
        const parentTag = parentEl.tagName;
        if (['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE'].includes(parentTag)) continue;
        const raw = node.nodeValue || '';
        const trimmed = raw.trim();
        if (!trimmed || trimmed === 'TeamLab') continue;

        const dyn = translateDynamicPattern(trimmed, lang);
        if (dyn && dyn !== trimmed) {
            node.nodeValue = raw.replace(trimmed, dyn);
            continue;
        }
        const mapped = phraseMap.get(trimmed);
        if (mapped && mapped !== trimmed) {
            node.nodeValue = raw.replace(trimmed, mapped);
        }
    }
}

let observerStarted = false;
let isApplying = false;

export function applyTranslations(root = document.body) {
    if (typeof document === 'undefined' || isApplying) return;
    const lang = getLanguage();
    document.documentElement.lang = lang;
    isApplying = true;
    try {
        translateNodeTree(root, lang);
    } finally {
        isApplying = false;
    }
}

export function setLanguage(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) return;
    try {
        window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
        // ignore storage errors
    }
    applyTranslations(document.body);
    window.dispatchEvent(new CustomEvent('teamlab:languagechange', { detail: { lang } }));
}

export function initI18n() {
    if (typeof document === 'undefined') return;
    applyTranslations(document.body);

    if (!observerStarted && typeof MutationObserver !== 'undefined') {
        observerStarted = true;
        const obs = new MutationObserver(() => {
            if (!isApplying) {
                applyTranslations(document.body);
            }
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }
}
