# Dokumentasi Schema Database — TeamLab

> **Terakhir diverifikasi (READ-ONLY via Supabase MCP):** `2026-12-02`
> **Project Supabase:** `TeamLab Database` (`xrogtvehdifxfuecisci`, `ap-south-1`, PostgreSQL `17.12.0.000`)
> **Catatan:** Seluruh informasi pada dokumen ini diambil langsung dari metadata PostgreSQL Supabase dan tidak memuat objek yang belum diterapkan.

---

## 1. Ringkasan Tabel (`schema: public`)

| No | Tabel | Jumlah Kolom | Primary Key | RLS Aktif | Force RLS | Jumlah Policy | Jumlah Baris Saat Verifikasi |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: | :---: |
| 1 | `public.study_programs` | 6 | `id` | `true` | `false` | 1 | 11 |
| 2 | `public.skills` | 6 | `id` | `true` | `false` | 1 | 40 |
| 3 | `public.study_program_skills` | 4 | `study_program_id`, `skill_id` | `true` | `false` | 1 | 82 |
| 4 | `public.profiles` | 14 | `id` | `true` | `false` | 3 | 0 |
| 5 | `public.profile_skills` | 2 | `profile_id`, `skill_id` | `true` | `false` | 3 | 0 |
| 6 | `public.teams` | 12 | `id` | `true` | `false` | 1 | 0 |
| 7 | `public.team_private_contacts` | 4 | `team_id` | `true` | `false` | 0 *(fail-closed)* | 0 |
| 8 | `public.team_positions` | 6 | `id` | `true` | `false` | 1 | 0 |
| 9 | `public.position_skills` | 2 | `position_id`, `skill_id` | `true` | `false` | 1 | 0 |
| 10 | `public.team_members` | 8 | `id` | `true` | `false` | 0 *(fail-closed)* | 0 |
| 11 | `public.applications` | 8 | `id` | `true` | `false` | 0 *(fail-closed)* | 0 |

---

## 2. Diagram Relasi Tabel Aktual

```text
public.study_programs (id) ── 1 : N (ON DELETE CASCADE) ──▶ public.study_program_skills (study_program_id, skill_id) ◀── N : 1 public.skills (id)
    │ 1                                                                                                                          ▲  ▲
    │ (profiles_study_program_id_fkey, ON DELETE RESTRICT)                                                                       │  │
    ▼ N                                                                                                                          │  │
auth.users (id) ── 1 : 1 (ON DELETE CASCADE) ──▶ public.profiles (id)                                                            │  │
                                                      ├── 1 : N (ON DELETE CASCADE)  ──▶ public.profile_skills (profile_id, skill_id)
                                                      ├── 1 : N (ON DELETE RESTRICT) ──▶ public.teams (id)                          │
                                                      │                                     │                                       │
                                                      │                                     ├── 1 : 0..1 (ON DELETE CASCADE) ──▶ public.team_private_contacts (team_id)
                                                      │                                     ├── 1 : N    (ON DELETE CASCADE) ──▶ public.team_positions (team_id, id)
                                                      │                                     │                                        │
                                                      │                                     │                                        ├── 1 : N (ON DELETE CASCADE) ──▶ public.position_skills (position_id, skill_id) ──┘
                                                      │                                     │                                        ├── 1 : N (composite FK, ON DELETE NO ACTION) ──▶ public.team_members
                                                      │                                     │                                        └── 1 : N (composite FK, ON DELETE NO ACTION) ──▶ public.applications
                                                      │                                     ├── 1 : N    (ON DELETE CASCADE) ──▶ public.team_members (team_id)
                                                      │                                     └── 1 : N    (ON DELETE CASCADE) ──▶ public.applications (team_id)
                                                      │
                                                      ├── 1 : N (ON DELETE CASCADE)  ──▶ public.team_members (profile_id)
                                                      └── 1 : N (ON DELETE CASCADE)  ──▶ public.applications (applicant_id)
```

---

## 3. Detail Struktur Kolom Setiap Tabel

### A. `public.study_programs`

Master data non-PII berisi 11 program studi awal TeamLab. Dapat dibaca oleh `anon` dan `authenticated` khusus baris `is_active = true` (untuk halaman Register).

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `id` | `bigint` (`int8`) | `NO` | `IDENTITY (BY DEFAULT)` | **PK** |
| 2 | `code` | `text` (`text`) | `NO` | - | Kode singkat unik case-insensitive & trimmed (`SI`, `TI`, `MNJ`, dst.) |
| 3 | `name` | `text` (`text`) | `NO` | - | Nama program studi unik case-insensitive & trimmed (tidak boleh kosong) |
| 4 | `is_active` | `boolean` (`bool`) | `NO` | `true` | Status aktif (hanya baris aktif yang tampil & valid saat registrasi) |
| 5 | `created_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu record dibuat |
| 6 | `updated_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Diperbarui otomatis oleh trigger `on_study_programs_updated` |

### B. `public.skills`

Master data non-PII berisi 40 master skill dalam 8 kategori. Dapat dibaca oleh `anon` dan `authenticated` khusus baris `is_active = true`.

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `id` | `bigint` (`int8`) | `NO` | `IDENTITY (BY DEFAULT)` | **PK** |
| 2 | `name` | `text` (`text`) | `NO` | - | **UNIQUE** (`skills_name_key`) & unik case-insensitive/trimmed (`idx_skills_name_normalized`) |
| 3 | `category` | `text` (`text`) | `NO` | `'Manajemen & Soft Skills'::text` | Salah satu dari 8 kategori standar (`skills_category_check`) |
| 4 | `is_active` | `boolean` (`bool`) | `NO` | `true` | Status aktif (wajib `true` saat dipilih di profil maupun pembuatan tim) |
| 5 | `created_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu record dibuat |
| 6 | `updated_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Diperbarui otomatis oleh trigger `on_skills_updated` |

### C. `public.study_program_skills`

Tabel pemetaan rekomendasi skill per program studi (82 relasi memetakan seluruh 40 skill). Dapat dibaca oleh `anon` dan `authenticated` hanya jika `study_programs.is_active = true` dan `skills.is_active = true`.

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `study_program_id` | `bigint` (`int8`) | `NO` | - | **PK (komposit)**, **FK** -> `public.study_programs(id)` (`ON DELETE CASCADE`) |
| 2 | `skill_id` | `bigint` (`int8`) | `NO` | - | **PK (komposit)**, **FK** -> `public.skills(id)` (`ON DELETE CASCADE`) |
| 3 | `priority` | `smallint` (`int2`) | `NO` | `1` | Prioritas rekomendasi (`1` = utama, `2` = pendukung, `3` = tambahan) |
| 4 | `created_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu pemetaan dibuat |

### D. `public.profiles`

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `id` | `uuid` (`uuid`) | `NO` | - | **PK**, **FK** -> `auth.users(id)` (`ON DELETE CASCADE`) |
| 2 | `first_name` | `text` (`text`) | `NO` | - | Nama depan mahasiswa |
| 3 | `last_name` | `text` (`text`) | `NO` | - | Nama belakang mahasiswa |
| 4 | `university` | `text` (`text`) | `YES` | - | Nama universitas / institusi |
| 5 | `study_program` | `text` (`text`) | `YES` | - | Nama program studi ter-normalisasi dari master `study_programs` (kompatibilitas) |
| 6 | `primary_skill` | `text` (`text`) | `YES` | - | Keahlian utama |
| 7 | `primary_role` | `text` (`text`) | `YES` | - | Peran utama dalam tim |
| 8 | `bio` | `text` (`text`) | `YES` | - | Deskripsi singkat / About |
| 9 | `github_url` | `text` (`text`) | `YES` | - | Tautan profil GitHub |
| 10 | `linkedin_url` | `text` (`text`) | `YES` | - | Tautan profil LinkedIn |
| 11 | `portfolio_url` | `text` (`text`) | `YES` | - | Tautan portofolio |
| 12 | `created_at` | `timestamp with time zone` (`timestamptz`) | `YES` | `now()` | Waktu profil dibuat |
| 13 | `updated_at` | `timestamp with time zone` (`timestamptz`) | `YES` | `now()` | Diperbarui otomatis oleh trigger `on_profiles_updated` |
| 14 | `study_program_id` | `bigint` (`int8`) | `YES` | - | **FK** -> `public.study_programs(id)` (`ON DELETE RESTRICT`); wajib diisi saat registrasi email |

### E. `public.profile_skills`

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `profile_id` | `uuid` (`uuid`) | `NO` | - | **PK (komposit)**, **FK** -> `public.profiles(id)` (`ON DELETE CASCADE`) |
| 2 | `skill_id` | `bigint` (`int8`) | `NO` | - | **PK (komposit)**, **FK** -> `public.skills(id)` (`ON DELETE CASCADE`) |

### F. `public.teams`

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `id` | `bigint` (`int8`) | `NO` | `IDENTITY (BY DEFAULT)` | **PK** |
| 2 | `created_by` | `uuid` (`uuid`) | `NO` | - | **FK** -> `public.profiles(id)` (`ON DELETE RESTRICT`) |
| 3 | `name` | `text` (`text`) | `NO` | - | Nama tim (tidak boleh kosong/whitespace) |
| 4 | `description` | `text` (`text`) | `NO` | - | Deskripsi tim (tidak boleh kosong/whitespace) |
| 5 | `competition_name` | `text` (`text`) | `NO` | - | Nama kompetisi/lomba (tidak boleh kosong/whitespace) |
| 6 | `competition_category` | `text` (`text`) | `NO` | - | Kategori kompetisi (tidak boleh kosong/whitespace) |
| 7 | `registration_link` | `text` (`text`) | `YES` | - | Tautan pendaftaran lomba (opsional) |
| 8 | `deadline` | `timestamp with time zone` (`timestamptz`) | `YES` | - | Tenggat pendaftaran lomba (opsional) |
| 9 | `status` | `text` (`text`) | `NO` | `'open'::text` | Status tim: `open`, `closed`, atau `completed` |
| 10 | `created_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu tim dibuat |
| 11 | `updated_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Diperbarui otomatis oleh trigger `on_teams_updated` |
| 12 | `resource_link` | `text` (`text`) | `YES` | - | Link guidebook/Drive/sumber lomba (`http://` atau `https://` bila diisi) |

### G. `public.team_private_contacts`

Tabel privat 1:1 untuk mengisolasi `whatsapp_link` agar tidak terbaca melalui `SELECT` umum `public.teams` (*fail-closed*: 0 privilege untuk `PUBLIC`/`anon`/`authenticated`, 0 policy pada Sprint 1).

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `team_id` | `bigint` (`int8`) | `NO` | - | **PK**, **FK** -> `public.teams(id)` (`ON DELETE CASCADE`) |
| 2 | `whatsapp_link` | `text` (`text`) | `NO` | - | Link grup WhatsApp/kontak privat tim (wajib `http://` atau `https://`) |
| 3 | `created_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu record dibuat |
| 4 | `updated_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Diperbarui otomatis oleh trigger `on_team_private_contacts_updated` |

### H. `public.team_positions`

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `id` | `bigint` (`int8`) | `NO` | `IDENTITY (BY DEFAULT)` | **PK**; bagian dari `UNIQUE (team_id, id)` untuk composite FK |
| 2 | `team_id` | `bigint` (`int8`) | `NO` | - | **FK** -> `public.teams(id)` (`ON DELETE CASCADE`) |
| 3 | `role_name` | `text` (`text`) | `NO` | - | Nama posisi/role (unik case-insensitive & trimmed dalam satu tim) |
| 4 | `description` | `text` (`text`) | `YES` | - | Deskripsi tanggung jawab posisi (opsional) |
| 5 | `required_members` | `integer` (`int4`) | `NO` | `1` | Jumlah anggota dibutuhkan (`> 0`) |
| 6 | `created_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu posisi dibuat |

### I. `public.position_skills`

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `position_id` | `bigint` (`int8`) | `NO` | - | **PK (komposit)**, **FK** -> `public.team_positions(id)` (`ON DELETE CASCADE`) |
| 2 | `skill_id` | `bigint` (`int8`) | `NO` | - | **PK (komposit)**, **FK** -> `public.skills(id)` (`ON DELETE CASCADE`) |

### J. `public.team_members`

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `id` | `bigint` (`int8`) | `NO` | `IDENTITY (BY DEFAULT)` | **PK** |
| 2 | `team_id` | `bigint` (`int8`) | `NO` | - | **FK** -> `public.teams(id)` (`ON DELETE CASCADE`); bagian composite FK & `UNIQUE (team_id, profile_id)` |
| 3 | `profile_id` | `uuid` (`uuid`) | `NO` | - | **FK** -> `public.profiles(id)` (`ON DELETE CASCADE`) |
| 4 | `position_id` | `bigint` (`int8`) | `YES` | - | Composite **FK** `(team_id, position_id)` -> `public.team_positions(team_id, id)` (`ON DELETE NO ACTION`) |
| 5 | `is_leader` | `boolean` (`bool`) | `NO` | `false` | Penanda ketua tim (maks. 1 per tim via partial unique index; tidak mengonsumsi slot posisi) |
| 6 | `member_status` | `text` (`text`) | `NO` | - | Status: `waiting_assignment`, `provisional`, `active`, `removed` |
| 7 | `joined_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu bergabung / diterima ke tim |
| 8 | `finalized_at` | `timestamp with time zone` (`timestamptz`) | `YES` | - | Wajib `NOT NULL` untuk anggota biasa `active`; wajib `NULL` untuk `waiting_assignment`/`provisional`; fleksibel untuk ketua & `removed` |

### K. `public.applications`

| Urutan | Kolom | Tipe Data (`udt_name`) | Nullable | Default / Identity | Keterangan |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `id` | `bigint` (`int8`) | `NO` | `IDENTITY (BY DEFAULT)` | **PK** |
| 2 | `team_id` | `bigint` (`int8`) | `NO` | - | **FK** -> `public.teams(id)` (`ON DELETE CASCADE`); bagian composite FK & `UNIQUE (team_id, applicant_id)` |
| 3 | `position_id` | `bigint` (`int8`) | `NO` | - | Composite **FK** `(team_id, position_id)` -> `public.team_positions(team_id, id)` (`ON DELETE NO ACTION`) |
| 4 | `applicant_id` | `uuid` (`uuid`) | `NO` | - | **FK** -> `public.profiles(id)` (`ON DELETE CASCADE`) |
| 5 | `message` | `text` (`text`) | `YES` | - | Pesan lamaran (opsional; jika diisi tidak boleh hanya spasi) |
| 6 | `status` | `text` (`text`) | `NO` | `'pending'::text` | Status lamaran: `pending`, `accepted`, `rejected`, `withdrawn` |
| 7 | `created_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Waktu lamaran dibuat |
| 8 | `updated_at` | `timestamp with time zone` (`timestamptz`) | `NO` | `now()` | Diperbarui otomatis oleh trigger `on_applications_updated` |

---

## 4. Daftar Constraint (`pg_constraint`, Total: 51 Constraint)

| Tabel | Nama Constraint | Jenis | Definisi |
| :--- | :--- | :--- | :--- |
| `public.study_programs` | `study_programs_pkey` | `PK` | `PRIMARY KEY (id)` |
| `public.study_programs` | `study_programs_code_not_blank_check` | `CHECK` | `length(btrim(code)) > 0` |
| `public.study_programs` | `study_programs_name_not_blank_check` | `CHECK` | `length(btrim(name)) > 0` |
| `public.skills` | `skills_pkey` | `PK` | `PRIMARY KEY (id)` |
| `public.skills` | `skills_name_key` | `UNIQUE` | `UNIQUE (name)` |
| `public.skills` | `skills_name_not_blank_check` | `CHECK` | `length(btrim(name)) > 0` |
| `public.skills` | `skills_category_check` | `CHECK` | `category IN ('Teknologi & Pengembangan', 'Data & Sistem', 'Desain & Kreatif', 'Bisnis & Keuangan', 'Rekayasa & Hardware', 'Komunikasi, Sosial & Hukum', 'Pendidikan & Riset', 'Manajemen & Soft Skills')` |
| `public.study_program_skills` | `study_program_skills_pkey` | `PK` | `PRIMARY KEY (study_program_id, skill_id)` |
| `public.study_program_skills` | `study_program_skills_study_program_id_fkey` | `FK` | `FOREIGN KEY (study_program_id) REFERENCES study_programs(id) ON DELETE CASCADE` |
| `public.study_program_skills` | `study_program_skills_skill_id_fkey` | `FK` | `FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE` |
| `public.study_program_skills` | `study_program_skills_priority_check` | `CHECK` | `priority >= 1 AND priority <= 3` |
| `public.profiles` | `profiles_pkey` | `PK` | `PRIMARY KEY (id)` |
| `public.profiles` | `profiles_id_fkey` | `FK` | `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE` |
| `public.profiles` | `profiles_study_program_id_fkey` | `FK` | `FOREIGN KEY (study_program_id) REFERENCES study_programs(id) ON DELETE RESTRICT` |
| `public.profile_skills` | `profile_skills_pkey` | `PK` | `PRIMARY KEY (profile_id, skill_id)` |
| `public.profile_skills` | `profile_skills_profile_id_fkey` | `FK` | `FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE` |
| `public.profile_skills` | `profile_skills_skill_id_fkey` | `FK` | `FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE` |
| `public.teams` | `teams_pkey` | `PK` | `PRIMARY KEY (id)` |
| `public.teams` | `teams_created_by_fkey` | `FK` | `FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE RESTRICT` |
| `public.teams` | `teams_status_check` | `CHECK` | `status IN ('open', 'closed', 'completed')` |
| `public.teams` | `teams_name_not_blank_check` | `CHECK` | `length(btrim(name)) > 0` |
| `public.teams` | `teams_description_not_blank_check` | `CHECK` | `length(btrim(description)) > 0` |
| `public.teams` | `teams_competition_name_not_blank_check` | `CHECK` | `length(btrim(competition_name)) > 0` |
| `public.teams` | `teams_competition_category_not_blank_check` | `CHECK` | `length(btrim(competition_category)) > 0` |
| `public.teams` | `teams_resource_link_check` | `CHECK` | `resource_link IS NULL OR (length(btrim(resource_link)) > 0 AND btrim(resource_link) ~* '^https?://')` |
| `public.team_private_contacts` | `team_private_contacts_pkey` | `PK` | `PRIMARY KEY (team_id)` |
| `public.team_private_contacts` | `team_private_contacts_team_id_fkey` | `FK` | `FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE` |
| `public.team_private_contacts` | `team_private_contacts_whatsapp_link_check` | `CHECK` | `length(btrim(whatsapp_link)) > 0 AND btrim(whatsapp_link) ~* '^https?://'` |
| `public.team_positions` | `team_positions_pkey` | `PK` | `PRIMARY KEY (id)` |
| `public.team_positions` | `team_positions_team_id_fkey` | `FK` | `FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE` |
| `public.team_positions` | `team_positions_team_id_id_key` | `UNIQUE` | `UNIQUE (team_id, id)` |
| `public.team_positions` | `team_positions_role_name_not_blank_check` | `CHECK` | `length(btrim(role_name)) > 0` |
| `public.team_positions` | `team_positions_required_members_check` | `CHECK` | `required_members > 0` |
| `public.position_skills` | `position_skills_pkey` | `PK` | `PRIMARY KEY (position_id, skill_id)` |
| `public.position_skills` | `position_skills_position_id_fkey` | `FK` | `FOREIGN KEY (position_id) REFERENCES team_positions(id) ON DELETE CASCADE` |
| `public.position_skills` | `position_skills_skill_id_fkey` | `FK` | `FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE` |
| `public.team_members` | `team_members_pkey` | `PK` | `PRIMARY KEY (id)` |
| `public.team_members` | `team_members_team_id_fkey` | `FK` | `FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE` |
| `public.team_members` | `team_members_profile_id_fkey` | `FK` | `FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE` |
| `public.team_members` | `team_members_team_position_fkey` | `Composite FK` | `FOREIGN KEY (team_id, position_id) REFERENCES team_positions(team_id, id)` (`NO ACTION`) |
| `public.team_members` | `team_members_team_id_profile_id_key` | `UNIQUE` | `UNIQUE (team_id, profile_id)` |
| `public.team_members` | `team_members_status_check` | `CHECK` | `member_status IN ('waiting_assignment', 'provisional', 'active', 'removed')` |
| `public.team_members` | `team_members_role_status_consistency_check` | `CHECK` | Konsistensi 5 cabang `(is_leader, member_status, position_id)` |
| `public.team_members` | `team_members_finalized_at_check` | `CHECK` | Ketua `active` bebas; `waiting_assignment`/`provisional` wajib `NULL`; anggota biasa `active` wajib `NOT NULL`; `removed` bebas |
| `public.applications` | `applications_pkey` | `PK` | `PRIMARY KEY (id)` |
| `public.applications` | `applications_team_id_fkey` | `FK` | `FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE` |
| `public.applications` | `applications_applicant_id_fkey` | `FK` | `FOREIGN KEY (applicant_id) REFERENCES profiles(id) ON DELETE CASCADE` |
| `public.applications` | `applications_team_position_fkey` | `Composite FK` | `FOREIGN KEY (team_id, position_id) REFERENCES team_positions(team_id, id)` (`NO ACTION`) |
| `public.applications` | `applications_team_id_applicant_id_key` | `UNIQUE` | `UNIQUE (team_id, applicant_id)` |
| `public.applications` | `applications_status_check` | `CHECK` | `status IN ('pending', 'accepted', 'rejected', 'withdrawn')` |
| `public.applications` | `applications_message_not_blank_check` | `CHECK` | `message IS NULL OR length(btrim(message)) > 0` |

---

## 5. Daftar Index (`pg_indexes`, Total: 35 Index) & Sequence (`pg_sequences`)

### A. Index (0 Duplikat, 0 Unindexed Foreign Keys)

| Tabel | Nama Index | Definisi |
| :--- | :--- | :--- |
| `public.study_programs` | `study_programs_pkey` | `UNIQUE btree (id)` |
| `public.study_programs` | `idx_study_programs_code_normalized` | `UNIQUE btree (lower(btrim(code)))` |
| `public.study_programs` | `idx_study_programs_name_normalized` | `UNIQUE btree (lower(btrim(name)))` |
| `public.skills` | `skills_pkey` | `UNIQUE btree (id)` |
| `public.skills` | `skills_name_key` | `UNIQUE btree (name)` |
| `public.skills` | `idx_skills_name_normalized` | `UNIQUE btree (lower(btrim(name)))` |
| `public.skills` | `idx_skills_category_active` | `btree (category) WHERE (is_active = true)` |
| `public.study_program_skills` | `study_program_skills_pkey` | `UNIQUE btree (study_program_id, skill_id)` |
| `public.study_program_skills` | `idx_study_program_skills_skill_id` | `btree (skill_id)` |
| `public.profiles` | `profiles_pkey` | `UNIQUE btree (id)` |
| `public.profiles` | `idx_profiles_study_program_id` | `btree (study_program_id)` |
| `public.profile_skills` | `profile_skills_pkey` | `UNIQUE btree (profile_id, skill_id)` |
| `public.profile_skills` | `idx_profile_skills_skill_id` | `btree (skill_id)` |
| `public.teams` | `teams_pkey` | `UNIQUE btree (id)` |
| `public.teams` | `idx_teams_created_by` | `btree (created_by)` |
| `public.teams` | `idx_teams_status_created_at` | `btree (status, created_at DESC)` |
| `public.teams` | `idx_teams_competition_category` | `btree (competition_category)` |
| `public.teams` | `idx_teams_deadline` | `btree (deadline) WHERE (deadline IS NOT NULL)` |
| `public.team_private_contacts` | `team_private_contacts_pkey` | `UNIQUE btree (team_id)` |
| `public.team_positions` | `team_positions_pkey` | `UNIQUE btree (id)` |
| `public.team_positions` | `team_positions_team_id_id_key` | `UNIQUE btree (team_id, id)` |
| `public.team_positions` | `idx_team_positions_team_id_role_name_normalized` | `UNIQUE btree (team_id, lower(btrim(role_name)))` |
| `public.position_skills` | `position_skills_pkey` | `UNIQUE btree (position_id, skill_id)` |
| `public.position_skills` | `idx_position_skills_skill_id` | `btree (skill_id)` |
| `public.team_members` | `team_members_pkey` | `UNIQUE btree (id)` |
| `public.team_members` | `team_members_team_id_profile_id_key` | `UNIQUE btree (team_id, profile_id)` |
| `public.team_members` | `idx_team_members_one_leader_per_team` | `UNIQUE btree (team_id) WHERE (is_leader = true)` |
| `public.team_members` | `idx_team_members_profile_id` | `btree (profile_id)` |
| `public.team_members` | `idx_team_members_team_id_position_id` | `btree (team_id, position_id)` |
| `public.team_members` | `idx_team_members_team_id_status` | `btree (team_id, member_status)` |
| `public.applications` | `applications_pkey` | `UNIQUE btree (id)` |
| `public.applications` | `applications_team_id_applicant_id_key` | `UNIQUE btree (team_id, applicant_id)` |
| `public.applications` | `idx_applications_applicant_id_created_at` | `btree (applicant_id, created_at DESC)` |
| `public.applications` | `idx_applications_team_id_position_id` | `btree (team_id, position_id)` |
| `public.applications` | `idx_applications_team_id_status_created_at` | `btree (team_id, status, created_at DESC)` |

### B. Sequence

| Schema | Nama Sequence | Tipe Data | Start Value | Increment | Pemilik Kolom |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `public` | `study_programs_id_seq` | `bigint` | `1` | `1` | `public.study_programs.id` (`IDENTITY BY DEFAULT`) |
| `public` | `skills_id_seq` | `bigint` | `1` | `1` | `public.skills.id` (`IDENTITY BY DEFAULT`) |
| `public` | `teams_id_seq` | `bigint` | `1` | `1` | `public.teams.id` (`IDENTITY BY DEFAULT`) |
| `public` | `team_positions_id_seq` | `bigint` | `1` | `1` | `public.team_positions.id` (`IDENTITY BY DEFAULT`) |
| `public` | `team_members_id_seq` | `bigint` | `1` | `1` | `public.team_members.id` (`IDENTITY BY DEFAULT`) |
| `public` | `applications_id_seq` | `bigint` | `1` | `1` | `public.applications.id` (`IDENTITY BY DEFAULT`) |

---

## 6. Database Functions & RPC (`schema: public`)

| Nama Fungsi | Language | Return Type | Mode Keamanan | `search_path` | `public` / `anon` `EXEC` | `authenticated` `EXEC` | Keterangan |
| :--- | :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| `public.handle_new_user()` | `plpgsql` | `trigger` | `SECURITY DEFINER` | `""` | `false` / `false` | `false` | Diperbarui pada `20261202120304` — auto-create `public.profiles` dengan validasi wajib program studi aktif untuk `provider = 'email'`, validasi konsistensi `(study_program_id, study_program)`, dan kompatibilitas OAuth |
| `public.handle_profile_updated_at()` | `plpgsql` | `trigger` | `SECURITY INVOKER` | `""` | `true` / `true` | `true` | Migration `20261201152502` — auto-update `updated_at = now()` (dipakai `profiles`, `study_programs`, `skills`, `teams`, `team_private_contacts`, `applications`) |
| `public.get_team_position_capacities(bigint[])` | `plpgsql` | `TABLE(team_id, position_id, required_members, filled_slots, remaining_slots)` | `SECURITY DEFINER` | `""` | `false` / `false` | `true` | Migration `20261201183933` — agregasi slot terisi (`provisional` & `active` non-leader) tanpa membuka `team_members` / PII |
| `public.create_team_with_leader(text, text, text, text, text, timestamptz, jsonb, text, text)` | `plpgsql` | `bigint` | `SECURITY DEFINER` | `""` | `false` / `false` | `true` | Diperbarui pada `20261202120522` — RPC atomik 9 parameter membuat `teams` (+ `resource_link`), `team_private_contacts` (+ `whatsapp_link`), ketua `team_members`, `team_positions`, & `position_skills` (hanya menerima `skills.is_active = true` dan validasi `jsonb_typeof` terpisah) |
| `public.rls_auto_enable()` | `plpgsql` | `event_trigger` | `SECURITY DEFINER` | `pg_catalog` | `true` / `true` | `true` | Bawaan Supabase untuk event trigger `ensure_rls` |

---

## 7. Database Triggers (`auth.users`, `public`, & Event Trigger)

### A. Table Triggers (Total: 7 Triggers)

| Tabel Target | Nama Trigger | Status | Definisi |
| :--- | :--- | :---: | :--- |
| `auth.users` | `on_auth_user_created` | Aktif (`O`) | `AFTER INSERT ON auth.users EXECUTE FUNCTION handle_new_user()` |
| `public.profiles` | `on_profiles_updated` | Aktif (`O`) | `BEFORE UPDATE ON public.profiles EXECUTE FUNCTION handle_profile_updated_at()` |
| `public.study_programs` | `on_study_programs_updated` | Aktif (`O`) | `BEFORE UPDATE ON public.study_programs EXECUTE FUNCTION handle_profile_updated_at()` |
| `public.skills` | `on_skills_updated` | Aktif (`O`) | `BEFORE UPDATE ON public.skills EXECUTE FUNCTION handle_profile_updated_at()` |
| `public.teams` | `on_teams_updated` | Aktif (`O`) | `BEFORE UPDATE ON public.teams EXECUTE FUNCTION handle_profile_updated_at()` |
| `public.team_private_contacts` | `on_team_private_contacts_updated` | Aktif (`O`) | `BEFORE UPDATE ON public.team_private_contacts EXECUTE FUNCTION handle_profile_updated_at()` |
| `public.applications` | `on_applications_updated` | Aktif (`O`) | `BEFORE UPDATE ON public.applications EXECUTE FUNCTION handle_profile_updated_at()` |

### B. Event Trigger Terkait Schema `public`

| Nama Event Trigger | Event | Status | Fungsi |
| :--- | :--- | :---: | :--- |
| `ensure_rls` | `ddl_command_end` | Aktif (`O`) | `public.rls_auto_enable()` |

---

## 8. Hak Akses Tabel (`GRANT`) — Terverifikasi Pasca Hardening

| Tabel | Role `anon` | Role `authenticated` | Keterangan |
| :--- | :--- | :--- | :--- |
| `public.study_programs` | `SELECT` | `SELECT` | Master data non-PII (khusus baris `is_active = true` via RLS) |
| `public.skills` | `SELECT` | `SELECT` | Master data non-PII (khusus baris `is_active = true` via RLS) |
| `public.study_program_skills` | `SELECT` | `SELECT` | Master data non-PII (khusus relasi prodi & skill aktif via RLS) |
| `public.profiles` | `NONE` | `INSERT, SELECT, UPDATE` | `REFERENCES, TRIGGER, TRUNCATE` telah dicabut |
| `public.profile_skills` | `NONE` | `DELETE, INSERT, SELECT` | `INSERT` dibatasi hanya ke skill `is_active = true` |
| `public.teams` | `NONE` | `SELECT` | Pembuatan via `create_team_with_leader()` |
| `public.team_positions` | `NONE` | `SELECT` | Pembuatan via `create_team_with_leader()` |
| `public.position_skills` | `NONE` | `SELECT` | Pembuatan via `create_team_with_leader()` |
| `public.team_private_contacts` | `NONE` | `NONE` | **100% *fail-closed*** (`REVOKE ALL PRIVILEGES`) |
| `public.team_members` | `NONE` | `NONE` | **100% *fail-closed*** (kapasitas via `get_team_position_capacities()`) |
| `public.applications` | `NONE` | `NONE` | **100% *fail-closed*** (di luar scope Sprint 1) |

---

## 9. Row Level Security (RLS) & Policies (Total: 12 Policies)

Seluruh 11 tabel pada schema `public` memiliki **RLS aktif (`true`)**.

| Tabel | Nama Policy | Operasi | Role | `USING` | `WITH CHECK` |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `public.study_programs` | `Anyone can view active study programs` | `SELECT` | `anon, authenticated` | `(is_active = true)` | - |
| `public.skills` | `Anyone can view active skills` | `SELECT` | `anon, authenticated` | `(is_active = true)` | - |
| `public.study_program_skills` | `Anyone can view active study program skills` | `SELECT` | `anon, authenticated` | `EXISTS (SELECT 1 FROM study_programs sp WHERE sp.id = study_program_skills.study_program_id AND sp.is_active = true) AND EXISTS (SELECT 1 FROM skills s WHERE s.id = study_program_skills.skill_id AND s.is_active = true)` | - |
| `public.profiles` | `Authenticated users can view all profiles` | `SELECT` | `authenticated` | `true` | - |
| `public.profiles` | `Users can insert their own profile` | `INSERT` | `authenticated` | - | `(( SELECT auth.uid() AS uid) = id)` |
| `public.profiles` | `Users can update their own profile` | `UPDATE` | `authenticated` | `(( SELECT auth.uid() AS uid) = id)` | `(( SELECT auth.uid() AS uid) = id)` |
| `public.profile_skills` | `Authenticated users can view profile skills` | `SELECT` | `authenticated` | `true` | - |
| `public.profile_skills` | `Users can add skills to their own profile` | `INSERT` | `authenticated` | - | `((( SELECT auth.uid() AS uid) = profile_id) AND (EXISTS ( SELECT 1 FROM skills s WHERE ((s.id = profile_skills.skill_id) AND (s.is_active = true)))))` |
| `public.profile_skills` | `Users can delete skills from their own profile` | `DELETE` | `authenticated` | `(( SELECT auth.uid() AS uid) = profile_id)` | - |
| `public.teams` | `Authenticated users can view open or own teams` | `SELECT` | `authenticated` | `((status = 'open'::text) OR (created_by = ( SELECT auth.uid() AS uid)))` | - |
| `public.team_positions` | `Authenticated users can view positions of visible teams` | `SELECT` | `authenticated` | `EXISTS (SELECT 1 FROM teams t WHERE t.id = team_positions.team_id AND (t.status = 'open' OR t.created_by = (SELECT auth.uid())))` | - |
| `public.position_skills` | `Authenticated users can view position skills of visible teams` | `SELECT` | `authenticated` | `EXISTS (SELECT 1 FROM team_positions tp JOIN teams t ON t.id = tp.team_id WHERE tp.id = position_skills.position_id AND (t.status = 'open' OR t.created_by = (SELECT auth.uid())))` | - |

> Tabel `public.team_private_contacts`, `public.team_members`, dan `public.applications` sengaja berstatus **RLS aktif (`true`), `0` policy, `0` privilege (`NONE`)** (*fail-closed*).


---

## Pembaruan Dashboard & Team Management (12 Desember 2026)

1. **`public.notifications`**:
   - Kolom: `id`, `user_id`, `type`, `title`, `message`, `related_team_id`, `related_application_id`, `action_url`, `is_read`, `read_at`, `created_at`.
   - RLS aktif: `SELECT` dan `UPDATE (is_read, read_at)` hanya untuk `user_id = auth.uid()`. Tidak ada `INSERT`/`DELETE` langsung dari client.
2. **Policy `SELECT` Terbatas**:
   - `public.team_members`: `team_members_select_own` (`profile_id = auth.uid()`) dan `team_members_select_by_leader` (Ketua Tim pemilik tim).
   - `public.applications`: `applications_select_applicant_or_leader` (pelamar atau Ketua Tim pemilik tim).
   - `public.team_private_contacts`: tetap *fail-closed* (`NONE`).
3. **RPC Baru (`SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` hanya `authenticated`)**:
   - `public.apply_to_team(p_team_id, p_position_id, p_message)`
   - `public.review_application(p_application_id, p_decision)`
   - `public.get_team_private_contact_for_leader(p_team_id)`
   - `public.update_team_info(...)`
   - `public.update_team_status(p_team_id, p_status)`
   - `public.upsert_team_position(...)`
   - `public.delete_team_position(p_team_id, p_position_id)`
   - `public.manage_team_member(p_team_id, p_member_id, p_action, p_new_position_id)`
