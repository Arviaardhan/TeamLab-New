# Dokumentasi Database Supabase — TeamLab

Dokumentasi ini disusun berdasarkan **audit read-only** terhadap database PostgreSQL live Supabase TeamLab (schema `public`, 17 tabel, 31 fungsi/RPC, 14 trigger, 23 RLS policy, dan 27 riwayat migration) serta repository project.

## Daftar Dokumen

| No | File | Deskripsi |
|---|---|---|
| 1 | [ERD.md](./ERD.md) | Entity Relationship Diagram (Mermaid Crow's Foot) seluruh tabel `public` & relasi `auth.users`. |
| 2 | [ERD.dbml](./ERD.dbml) | Definisi ERD format DBML siap impor ke [dbdiagram.io](https://dbdiagram.io). |
| 3 | [schema-documentation.md](./schema-documentation.md) | Dokumentasi lengkap seluruh 17 tabel, kolom, tipe data, PK/FK, default, dan constraint. |
| 4 | [relationships.md](./relationships.md) | Pemetaan seluruh relasi Foreign Key, kardinalitas, dan aturan `ON DELETE`. |
| 5 | [rls-policies.md](./rls-policies.md) | Dokumentasi seluruh 23 Row Level Security (RLS) policy, hak akses role, dan helper function. |
| 6 | [database-functions.md](./database-functions.md) | Dokumentasi seluruh 31 Database Functions / RPC (`SECURITY DEFINER` & `INVOKER`). |
| 7 | [triggers.md](./triggers.md) | Dokumentasi seluruh 14 trigger aktif pada schema `public`. |
| 8 | [constraints-and-indexes.md](./constraints-and-indexes.md) | Daftar UNIQUE, CHECK, FK constraints, dan partial/regular indexes. |
| 9 | [database-workflows.md](./database-workflows.md) | Diagram alur (Mermaid Flowchart) 10 proses bisnis utama database TeamLab. |
| 10 | [migration-history.md](./migration-history.md) | Riwayat 27 migration live Supabase dibandingkan dengan file migration di repository. |
| 11 | [data-dictionary.md](./data-dictionary.md) | Kamus istilah domain database TeamLab dalam Bahasa Indonesia. |

## Ringkasan Arsitektur Database
- **Engine**: PostgreSQL (Supabase) dengan Row Level Security (RLS) aktif pada seluruh tabel `public`.
- **Pola Keamanan**: Frontend hanya memiliki akses `SELECT` terbatas sesuai RLS; seluruh mutasi lintas tabel (pembuatan tim, lamaran, seleksi dua tahap, finalisasi, pencapaian, penghapusan tim) berjalan atomik melalui `SECURITY DEFINER` RPC dengan `SET search_path = ''`.
- **Integrasi Auth**: `public.profiles.id` terhubung 1:1 dengan `auth.users.id` melalui trigger `handle_new_user()`.
