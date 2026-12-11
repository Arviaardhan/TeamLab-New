# Dokumentasi UML Use Case Diagram — TeamLab

> **Project:** TeamLab (*Connect Skills, Build Teams.*)  
> **Standar Notasi:** UML 2.5 Use Case Diagram  

Dokumentasi ini berisi **General Use Case Diagram Sistem TeamLab** yang menggambarkan interaksi aktor **Mahasiswa** dan **Ketua Tim** dengan seluruh modul fungsional TeamLab.

## 1. File yang Tersedia

| Format | File | Keterangan |
| :--- | :--- | :--- |
| **SVG** | [01-general-use-case.svg](01-general-use-case.svg) | Format vektor utama untuk browser & laporan |
| **PNG Preview** | [01-general-use-case.png](png/01-general-use-case.png) | Pratinjau resolusi tinggi (`1760×1220`) |
| **draw.io XML** | [01-general-use-case.drawio](drawio/01-general-use-case.drawio) | File sumber yang dapat diedit di [app.diagrams.net](https://app.diagrams.net) |
| **PlantUML** | [01-general-use-case.puml](puml/01-general-use-case.puml) | File teks sumber PlantUML |

---

## 2. Aktor Sistem

1. **Mahasiswa** — Pengguna yang mencari tim lomba, mengelola profil & skill, mengirim dan memantau lamaran tim, melihat profil mahasiswa lain, serta memantau dashboard & notifikasi.
2. **Ketua Tim** — Pengguna yang membuat dan mengelola tim lomba, menentukan posisi dan skill, mencari & mengundang kandidat, mengevaluasi lamaran masuk, mengatur penempatan anggota & waiting list, serta memantau dashboard ketua tim.

Kedua aktor dihubungkan langsung ke use case sesuai kewenangannya menggunakan **Association** (garis solid), tanpa relasi *Generalization*.

---

## 3. Cakupan Modul (9 Modul Fungsional)

1. **Authentication:** `Register`, `Login`, `Logout`
2. **Profile:** `Melihat Profil`, `Mengelola Profil`, `Mengelola Skill`
3. **Team Discovery:** `Melihat Daftar Tim`, `Mencari Tim`, `Memfilter Tim`, `Melihat Detail Tim`
4. **Application:** `Mengirim Lamaran`, `Melihat Lamaran Saya`, `Melihat Status Lamaran`
5. **Dashboard:** `Melihat Dashboard`, `Melihat Ringkasan Tim`, `Melihat Notifikasi`
6. **Team Management:** `Membuat Tim`, `Mengelola Informasi Tim`, `Mengelola Posisi dan Skill`, `Melihat Anggota Tim`
7. **Talent:** `Mencari Mahasiswa`, `Melihat Profil Mahasiswa`, `Mengundang Kandidat`
8. **Application Management:** `Melihat Lamaran Masuk`, `Menerima Lamaran`, `Menolak Lamaran`
9. **Member Management:** `Mengatur Anggota`, `Menempatkan Anggota ke Posisi`, `Mengelola Waiting List`, `Melihat Dashboard Ketua Tim`, `Melihat Aktivitas Tim`
