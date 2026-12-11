# Dokumentasi Flowchart Sistem — TeamLab

> **Project:** TeamLab (*Connect Skills, Build Teams.*)  
> **Teknologi:** HTML, CSS, JavaScript (ES Modules), Supabase Auth, Supabase PostgreSQL  
> **Standar Simbol:** ISO 5807 / ANSI Flowchart Standard  

Dokumentasi ini berisi **8 flowchart terpisah** yang menggambarkan seluruh proses bisnis utama aplikasi **TeamLab**. Setiap diagram tersedia dalam 3 format:
1. **SVG (`.svg`)** — Format vektor utama yang dapat dibuka langsung di browser atau diimpor ke dokumen/laporan.
2. **draw.io XML (`.drawio`)** — File sumber yang dapat diedit secara visual di [app.diagrams.net](https://app.diagrams.net).
3. **PNG Preview (`.png`)** — Pratinjau resolusi tinggi untuk keperluan laporan akademik atau presentasi.

---

## 1. Simbol Standar & Sistem Warna

| Simbol | Bentuk ISO | Fungsi | Warna Fill | Warna Outline |
| :--- | :--- | :--- | :---: | :---: |
| **Terminator** | Oval / Elips (`ellipse`) | Awal (`Start`) dan akhir (`End`) alur | `#101A30` | `#101A30` |
| **Input / Output** | Jajar Genjang (`parallelogram`) | Input pengguna, pilihan menu, tampilan data | `#D5F8F1` | `#0F9688` |
| **Process** | Persegi Panjang (`rect`) | Validasi, query/simpan DB, kalkulasi, RPC | `#E0F0FF` | `#2685C5` |
| **Decision** | Belah Ketupat (`diamond`) | Percabangan kondisi (`YA`/`TIDAK`, dll.) | `#FFF1C9` | `#D99420` |
| **Error / Failed** | Jajar Genjang / Kotak | Pesan kesalahan atau kondisi gagal | `#FFE2E6` | `#DB4260` |
| **Success / Valid** | Jajar Genjang / Kotak | Konfirmasi berhasil atau status sukses | `#DDF8E6` | `#249C55` |
| **Off-Page Connector** | Pentagon | Penghubung ke diagram lain (Diagram 3 → 4) | `#DDF8E6` | `#249C55` |

**Warna Flowline (Panah):**
- `#334155` — Alur normal
- `#249C55` — Cabang `YA` / `BERHASIL` / `TERIMA`
- `#DB4260` — Cabang `TIDAK` / `GAGAL` / `TOLAK`

---

## 2. Daftar Flowchart

| No | Gambar | Nama Proses Bisnis | SVG | draw.io | PNG |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | Gambar 1 | **Authentication & Profile** | [01-authentication-profile.svg](01-authentication-profile.svg) | [01-authentication-profile.drawio](drawio/01-authentication-profile.drawio) | [01-authentication-profile.png](png/01-authentication-profile.png) |
| 2 | Gambar 2 | **Dashboard & Notifications** | [02-dashboard-notifications.svg](02-dashboard-notifications.svg) | [02-dashboard-notifications.drawio](drawio/02-dashboard-notifications.drawio) | [02-dashboard-notifications.png](png/02-dashboard-notifications.png) |
| 3 | Gambar 3 | **Explore Teams & Team Detail** | [03-explore-teams-detail.svg](03-explore-teams-detail.svg) | [03-explore-teams-detail.drawio](drawio/03-explore-teams-detail.drawio) | [03-explore-teams-detail.png](png/03-explore-teams-detail.png) |
| 4 | Gambar 4 | **Apply to Team** | [04-apply-to-team.svg](04-apply-to-team.svg) | [04-apply-to-team.drawio](drawio/04-apply-to-team.drawio) | [04-apply-to-team.png](png/04-apply-to-team.png) |
| 5 | Gambar 5 | **Create Team** | [05-create-team.svg](05-create-team.svg) | [05-create-team.drawio](drawio/05-create-team.drawio) | [05-create-team.png](png/05-create-team.png) |
| 6 | Gambar 6 | **View Other Profile & Invite Candidate** *(Rancangan)* | [06-view-profile-invite.svg](06-view-profile-invite.svg) | [06-view-profile-invite.drawio](drawio/06-view-profile-invite.drawio) | [06-view-profile-invite.png](png/06-view-profile-invite.png) |
| 7 | Gambar 7 | **Team Member Management** | [07-team-member-management.svg](07-team-member-management.svg) | [07-team-member-management.drawio](drawio/07-team-member-management.drawio) | [07-team-member-management.png](png/07-team-member-management.png) |
| 8 | Gambar 8 | **Application Management** | [08-application-management.svg](08-application-management.svg) | [08-application-management.drawio](drawio/08-application-management.drawio) | [08-application-management.png](png/08-application-management.png) |

---

## 3. Ringkasan Alur Masing-Masing Diagram

1. **Gambar 1 — Authentication & Profile:** Menggambarkan alur pembukaan website, pemilihan registrasi atau login, validasi input, autentikasi melalui Supabase Auth, pembuatan profil otomatis oleh trigger database, pengambilan session & profil, serta kelengkapan profil & skill sebelum masuk ke Dashboard.
2. **Gambar 2 — Dashboard & Notifications:** Menggambarkan pengambilan ringkasan tim dan lamaran, pengambilan notifikasi, serta penanganan 5 jenis notifikasi (*Lamaran Masuk*, *Lamaran Diterima*, *Lamaran Ditolak*, *Undangan Tim*, *Anggota Bergabung*) dan pembaruan status notifikasi.
3. **Gambar 3 — Explore Teams & Team Detail:** Menggambarkan tampilan daftar tim, pencarian berbasis kata kunci dan filter, peninjauan detail tim (posisi, skill, anggota), pengecekan ketersediaan slot posisi, serta konektor lanjutan ke Flowchart 4 (*Apply to Team*).
4. **Gambar 4 — Apply to Team:** Menggambarkan validasi ketersediaan posisi, pengecekan status keanggotaan dan riwayat lamaran pada posisi terkait, validasi pesan lamaran, penyimpanan ke tabel `applications` dengan status `Pending`, serta pembaruan informasi lamaran ketua tim.
5. **Gambar 5 — Create Team:** Menggambarkan pengisian informasi tim, penambahan satu atau lebih posisi beserta slot dan skill, input kontak privat, preview tim, validasi data, serta eksekusi transaksi atomik melalui RPC `create_team_with_leader()`.
6. **Gambar 6 — View Other Profile & Invite Candidate:** Menggambarkan pencarian talent berdasarkan nama atau skill, peninjauan profil & portofolio kandidat, serta alur pengiriman undangan tim. **Catatan:** Tabel `team_invitations` belum tersedia pada skema database TeamLab saat ini, sehingga bagian undangan pada diagram ini merupakan rancangan fitur.
7. **Gambar 7 — Team Member Management:** Menggambarkan pengelolaan anggota dan *waiting list* pada tim, pemeriksaan kesesuaian skill dan kapasitas slot posisi, penempatan anggota, serta pembaruan `team_members`, kapasitas, dan *waiting list*.
8. **Gambar 8 — Application Management:** Menggambarkan evaluasi lamaran masuk oleh ketua tim dengan tiga cabang keputusan (*Tolak*, *Pending*, dan *Terima*), mekanisme *waiting list* jika slot penuh, serta penempatan anggota jika slot tersedia.
