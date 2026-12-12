# Database Changelog — TeamLab

Dokumen ini mencatat seluruh perubahan dan migration yang telah diterapkan serta diverifikasi pada database Supabase **TeamLab Database** (`xrogtvehdifxfuecisci`).

---

## Daftar Migration Terverifikasi (`supabase_migrations.schema_migrations`)

| No | Versi (Timestamp UTC) | Nama Migration | File SQL | Status |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `20261201152433` | `add_auth_profile_trigger` | [20261201152433_add_auth_profile_trigger.sql](./migrations/20261201152433_add_auth_profile_trigger.sql) | Applied & Verified |
| 2 | `20261201152502` | `add_profiles_updated_at_trigger` | [20261201152502_add_profiles_updated_at_trigger.sql](./migrations/20261201152502_add_profiles_updated_at_trigger.sql) | Applied & Verified |
| 3 | `20261201152536` | `add_profiles_skills_grants_and_rls_policies` | [20261201152536_add_profiles_skills_grants_and_rls_policies.sql](./migrations/20261201152536_add_profiles_skills_grants_and_rls_policies.sql) | Applied & Verified |
| 4 | `20261201173208` | `create_team_core` | [20261201173208_create_team_core.sql](./migrations/20261201173208_create_team_core.sql) | Applied & Verified |
| 5 | `20261201174232` | `create_membership_and_applications` | [20261201174232_create_membership_and_applications.sql](./migrations/20261201174232_create_membership_and_applications.sql) | Applied & Verified |
| 6 | `20261201183853` | `add_team_contact_and_resource_links` | [20261201183853_add_team_contact_and_resource_links.sql](./migrations/20261201183853_add_team_contact_and_resource_links.sql) | Applied & Verified |
| 7 | `20261201183933` | `add_sprint1_rls_and_grants` | [20261201183933_add_sprint1_rls_and_grants.sql](./migrations/20261201183933_add_sprint1_rls_and_grants.sql) | Applied & Verified |
| 8 | `20261201184054` | `add_create_team_with_leader_rpc` | [20261201184054_add_create_team_with_leader_rpc.sql](./migrations/20261201184054_add_create_team_with_leader_rpc.sql) | Applied & Verified |
| 9 | `20261202120304` | `add_study_programs_and_skill_recommendations` | [20261202120304_add_study_programs_and_skill_recommendations.sql](./migrations/20261202120304_add_study_programs_and_skill_recommendations.sql) | Applied & Verified |
| 10 | `20261202120522` | `enforce_active_skills_in_create_team_rpc` | [20261202120522_enforce_active_skills_in_create_team_rpc.sql](./migrations/20261202120522_enforce_active_skills_in_create_team_rpc.sql) | Applied & Verified |

### Daftar Seed Data Terverifikasi

| No | Nama File Seed | Target Tabel | Status |
| :---: | :--- | :--- | :---: |
| 1 | [01_seed_study_programs_and_skills.sql](./seeds/01_seed_study_programs_and_skills.sql) | `study_programs` (11), `skills` (40), `study_program_skills` (82), backfill `profiles` | Executed & Idempotency Verified |

---

## Riwayat Perubahan Detail

### [Baseline Awal — Sebelum Pengelolaan via Supabase MCP]
- **Tanggal Project Dibuat:** `2026-11-24`
- **Objek Terverifikasi:**
  - Tabel `public.profiles` (13 kolom, PK `id`, FK `profiles_id_fkey` -> `auth.users(id) ON DELETE CASCADE`, RLS aktif).
  - Tabel `public.skills` (2 kolom, PK `id` identity, UNIQUE `name`, RLS aktif).
  - Tabel `public.profile_skills` (2 kolom, composite PK `(profile_id, skill_id)`, FK ke `profiles(id)` & `skills(id)` dengan `ON DELETE CASCADE`, RLS aktif).
- **Catatan:** Ketiga tabel dasar ini dibuat langsung sebelum alur migration MCP ditetapkan, sehingga tidak memiliki entri di `supabase_migrations.schema_migrations`.

---

### [2026-12-01] `20261201152433_add_auth_profile_trigger`
- **File SQL:** [20261201152433_add_auth_profile_trigger.sql](./migrations/20261201152433_add_auth_profile_trigger.sql)
- **Ringkasan Perubahan:**
  - Membuat fungsi `public.handle_new_user()` (`SECURITY DEFINER`, `SET search_path = ''`) untuk otomatis membuat baris pada `public.profiles` dari metadata registrasi `auth.users` dengan fallback aman untuk kolom `NOT NULL` (`first_name`, `last_name`).
  - Mencabut hak `EXECUTE` pada `public.handle_new_user()` dari `PUBLIC`, `anon`, dan `authenticated`.
  - Memasang trigger `on_auth_user_created` (`AFTER INSERT ON auth.users`).
- **Verifikasi:** Trigger aktif (`tgenabled = 'O'`), `is_security_definer = true`, `search_path = ""`, `anon_can_exec = false`, `auth_can_exec = false`.

---

### [2026-12-01] `20261201152502_add_profiles_updated_at_trigger`
- **File SQL:** [20261201152502_add_profiles_updated_at_trigger.sql](./migrations/20261201152502_add_profiles_updated_at_trigger.sql)
- **Ringkasan Perubahan:**
  - Membuat fungsi `public.handle_profile_updated_at()` (`SECURITY INVOKER`, `SET search_path = ''`).
  - Memasang trigger `on_profiles_updated` (`BEFORE UPDATE ON public.profiles`) untuk memperbarui kolom `updated_at = now()` secara otomatis.
- **Verifikasi:** Trigger aktif (`tgenabled = 'O'`), `is_security_definer = false`, `search_path = ""`.

---

### [2026-12-01] `20261201152536_add_profiles_skills_grants_and_rls_policies`
- **File SQL:** [20261201152536_add_profiles_skills_grants_and_rls_policies.sql](./migrations/20261201152536_add_profiles_skills_grants_and_rls_policies.sql)
- **Ringkasan Perubahan:**
  - Memberikan `GRANT` minimal khusus untuk role `authenticated`:
    - `public.profiles`: `SELECT, INSERT, UPDATE`
    - `public.skills`: `SELECT`
    - `public.profile_skills`: `SELECT, INSERT, DELETE`
  - Menambahkan 7 RLS Policies khusus `TO authenticated` (termasuk akses baca profil mahasiswa lain untuk fitur Talent, serta pembatasan ubah/tambah/hapus hanya untuk pemilik data melalui `(SELECT auth.uid())`).
- **Verifikasi:**
  - Seluruh `GRANT` dan 7 RLS policies terverifikasi aktif di `information_schema.role_table_grants` dan `pg_policies`.
  - Role `anon` tetap tidak memiliki akses `SELECT/INSERT/UPDATE/DELETE`.
  - Security Advisor bersih dari peringatan `rls_enabled_no_policy` (`0` findings).
  - Performance Advisor bersih dari peringatan `auth_rls_initplan` (`0` findings).

---

### [2026-12-01] Penetapan Standar Dokumentasi Database (`database/`)
- **Jenis:** Dokumentasi (tanpa perubahan database / READ-ONLY).
- **Ringkasan:** Pembuatan folder `database/` beserta `README.md`, `DATABASE_SCHEMA.md`, `DATABASE_CHANGELOG.md`, `migrations/`, dan `seeds/` sesuai hasil pemeriksaan langsung Supabase MCP.

---

### [2026-12-01] Review & Penyempurnaan Dokumentasi Database
- **Jenis:** Audit & pembaruan dokumentasi (tanpa perubahan database / READ-ONLY).
- **Ringkasan:**
  - Memverifikasi kecocokan MD5 ketiga file SQL di `database/migrations/` dengan `supabase_migrations.schema_migrations` (100% cocok).
  - Melengkapi `DATABASE_SCHEMA.md` dengan informasi sequence `public.skills_id_seq`, `Language` & `Return Type` pada tabel function, event trigger `ensure_rls`, serta catatan `service_role`.
  - Menambahkan prosedur operasional langkah-demi-langkah (*SOP*) pembuatan, penerapan, dan verifikasi migration via Supabase MCP pada `README.md`.

---

### [2026-12-02] `20261201173208_create_team_core` (Migration 1: Team Core)
- **File SQL:** [20261201173208_create_team_core.sql](./migrations/20261201173208_create_team_core.sql)
- **Ringkasan Perubahan:**
  - Membuat 3 tabel inti baru: `public.teams` (11 kolom), `public.team_positions` (6 kolom), dan `public.position_skills` (2 kolom) beserta sequence identity `teams_id_seq` dan `team_positions_id_seq`.
  - Menambahkan 15 constraint (3 PK, 4 FK dengan `ON DELETE RESTRICT` pada `teams.created_by` dan `ON DELETE CASCADE` pada `team_positions.team_id`, `position_skills.position_id`, `position_skills.skill_id`, 1 `UNIQUE (team_id, id)` untuk composite FK mendatang, dan 7 CHECK untuk status, non-blank text, serta `required_members > 0`).
  - Menambahkan 6 index eksplisit bebas duplikasi: `idx_team_positions_team_id_role_name_normalized` (unique case-insensitive & trimmed per tim), `idx_teams_created_by`, `idx_teams_status_created_at`, `idx_teams_competition_category`, `idx_teams_deadline` (partial index), dan `idx_position_skills_skill_id`.
  - Memasang trigger `on_teams_updated` (`BEFORE UPDATE ON public.teams`) yang menggunakan kembali fungsi eksisting `public.handle_profile_updated_at()`.
  - Mengaktifkan RLS pada ketiga tabel tanpa membuat `GRANT` maupun RLS Policies (disiapkan untuk migration keamanan tersendiri).
- **Verifikasi:**
  - Tercatat di `supabase_migrations.schema_migrations` dengan versi `20261201173208`, nama `create_team_core`, panjang `4485`, dan MD5 `8a73069106b96e0e70cec93e0bfe0f9c` (100% cocok dengan file lokal).
  - Seluruh 19 kolom baru, 15 constraint, 10 index (4 implisit + 6 eksplisit), 2 sequence, trigger `on_teams_updated` (`O`), dan event trigger `ensure_rls` (`O`) terverifikasi aktif di metadata Postgres.
  - RLS terverifikasi `true` (`policy_count = 0`) dan tidak ada hak CRUD `GRANT` untuk `anon`/`authenticated`.
  - Security Advisor melaporkan 3 info `0008_rls_enabled_no_policy` yang memang diharapkan (menunggu migration keamanan), tanpa warning baru. Performance Advisor melaporkan `0` `unindexed_foreign_keys` baru pada ketiga tabel.

---

### [2026-12-02] `20261201174232_create_membership_and_applications` (Migration 2: Membership & Applications)
- **File SQL:** [20261201174232_create_membership_and_applications.sql](./migrations/20261201174232_create_membership_and_applications.sql)
- **Ringkasan Perubahan:**
  - Membuat 2 tabel inti baru: `public.team_members` (8 kolom) dan `public.applications` (8 kolom) beserta sequence identity `team_members_id_seq` dan `applications_id_seq`.
  - Menambahkan 15 constraint (2 PK, 6 FK termasuk 2 composite FK `(team_id, position_id)` -> `public.team_positions(team_id, id)` dengan `ON DELETE NO ACTION`, 2 UNIQUE `UNIQUE(team_id, profile_id)` & `UNIQUE(team_id, applicant_id)`, serta 5 CHECK termasuk konsistensi 4 status anggota & aturan ketat `finalized_at`).
  - Menambahkan 7 index eksplisit bebas duplikasi: `idx_team_members_one_leader_per_team` (partial unique index satu ketua per tim), `idx_team_members_profile_id`, `idx_team_members_team_id_position_id`, `idx_team_members_team_id_status`, `idx_applications_applicant_id_created_at`, `idx_applications_team_id_position_id`, dan `idx_applications_team_id_status_created_at`.
  - Memasang trigger `on_applications_updated` (`BEFORE UPDATE ON public.applications`) yang menggunakan kembali fungsi eksisting `public.handle_profile_updated_at()`.
  - Mengaktifkan RLS pada kedua tabel tanpa membuat `GRANT` CRUD maupun RLS Policies (*fail-closed* hingga migration keamanan).
- **Verifikasi:**
  - Tercatat di `supabase_migrations.schema_migrations` dengan versi `20261201174232`, nama `create_membership_and_applications`, panjang `6581`, dan MD5 `e51558fe92009726a99d01812dd768ee` (100% cocok dengan file lokal).
  - Seluruh 16 kolom baru, 15 constraint, 11 index (4 implisit + 7 eksplisit), 2 sequence, trigger `on_applications_updated` (`O`), dan event trigger `ensure_rls` (`O`) terverifikasi aktif di metadata Postgres.
  - Pengujian live `CHECK` constraint dalam transaksi `BEGIN ... ROLLBACK` (0 baris tersisa) mengonfirmasi: anggota biasa `active` dengan `finalized_at IS NULL` ditolak (`23514` pada `team_members_finalized_at_check`), `provisional` dengan `finalized_at NOT NULL` ditolak (`23514`), sedangkan ketua `active` dengan `position_id IS NULL` & `finalized_at IS NULL`, anggota biasa `active` dengan `finalized_at NOT NULL`, serta `removed` dengan riwayat posisi & `finalized_at` lolos seluruh `CHECK` constraint.
  - Security Advisor melaporkan 2 info baru `0008_rls_enabled_no_policy` (total 5) yang sesuai rencana tanpa warning/error baru. Performance Advisor melaporkan `0` `unindexed_foreign_keys` baru dan `0` `duplicate_index`.

---

### [2026-12-02] `20261201183853_add_team_contact_and_resource_links`
- **File SQL:** [20261201183853_add_team_contact_and_resource_links.sql](./migrations/20261201183853_add_team_contact_and_resource_links.sql)
- **Ringkasan Perubahan:**
  - Menambahkan kolom opsional `resource_link TEXT NULL` dan `teams_resource_link_check` (`http://`/`https://`) pada `public.teams`.
  - Membuat tabel privat 1:1 `public.team_private_contacts` (`team_id` PK/FK `ON DELETE CASCADE`, `whatsapp_link NOT NULL` + `CHECK` URL, `created_at`, `updated_at`, trigger `on_team_private_contacts_updated`).
  - Mengaktifkan RLS dan menjalankan `REVOKE ALL PRIVILEGES ON TABLE public.team_private_contacts FROM PUBLIC, anon, authenticated`.
- **Verifikasi:** Tercatat di `schema_migrations` (`20261201183853`, panjang `2931`, MD5 `a88c614fdf1d31558073196a628bd0a5`); `rls=true`, `policies=0`, dan seluruh 7 privilege (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`) terkonfirmasi `false` untuk `anon` & `authenticated`.

---

### [2026-12-02] `20261201183933_add_sprint1_rls_and_grants`
- **File SQL:** [20261201183933_add_sprint1_rls_and_grants.sql](./migrations/20261201183933_add_sprint1_rls_and_grants.sql)
- **Ringkasan Perubahan:**
  - Mencabut `REFERENCES, TRIGGER, TRUNCATE` dari `anon` & `authenticated` pada seluruh 9 tabel `public`.
  - Memberikan `GRANT SELECT` minimal ke `authenticated` dan menambahkan 3 RLS `SELECT` policy berbasis visibilitas pada `public.teams`, `public.team_positions`, dan `public.position_skills`.
  - Membuat RPC agregasi `public.get_team_position_capacities(bigint[])` (`SECURITY DEFINER`, `SET search_path = ''`, `authenticated` only) tanpa membuka akses langsung ke `public.team_members`.
- **Verifikasi:** Tercatat di `schema_migrations` (`20261201183933`, panjang `5140`, MD5 `25ad10867f865a1c6c13ee8c99171c7f`); `anon` memiliki `NONE` pada semua 9 tabel; `team_private_contacts`, `team_members`, dan `applications` memiliki `NONE` untuk `authenticated`; 10 total RLS policies aktif; `get_team_position_capacities` terverifikasi `secdef=true`, `search_path=""`, `public_exec=false`, `anon_exec=false`, `auth_exec=true`.

---

### [2026-12-02] `20261201184054_add_create_team_with_leader_rpc`
- **File SQL:** [20261201184054_add_create_team_with_leader_rpc.sql](./migrations/20261201184054_add_create_team_with_leader_rpc.sql)
- **Ringkasan Perubahan:**
  - Membuat RPC atomik 9 parameter `public.create_team_with_leader(...)` (`SECURITY DEFINER`, `SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon`, `GRANT EXECUTE TO authenticated`) untuk membuat `public.teams` (+ `resource_link`), `public.team_private_contacts` (+ `whatsapp_link` bila diisi), ketua di `public.team_members`, `public.team_positions`, dan `public.position_skills` dalam satu transaksi.
- **Verifikasi:**
  - Tercatat di `schema_migrations` (`20261201184054`, panjang `9316`, MD5 `7c4dc5b291da8a82f35646e455dd958f`); tepat 1 signature 9 parameter (0 overload), `secdef=true`, `search_path=""`, `public_exec=false`, `anon_exec=false`, `auth_exec=true`.
  - Uji privasi live sebagai `SET LOCAL ROLE authenticated` (`BEGIN ... ROLLBACK`) mengonfirmasi `SELECT * FROM public.teams` dan `SELECT resource_link FROM public.teams` berhasil tanpa kolom `whatsapp_link`, sementara `SELECT * FROM public.team_private_contacts` dan `SELECT * FROM public.team_members` ditolak (`42501 permission denied`).
  - Security Advisor: 3 info `0008` (*fail-closed* yang diharapkan pada `applications`, `team_members`, `team_private_contacts`), 0 `0028` baru, 2 `0029` terkelola untuk kedua RPC `authenticated`. Performance Advisor: 0 `unindexed_foreign_keys` baru, 0 `duplicate_index`, 0 `auth_rls_initplan`.

---

### [2026-12-02] `20261202120304_add_study_programs_and_skill_recommendations`
- **File SQL:** [20261202120304_add_study_programs_and_skill_recommendations.sql](./migrations/20261202120304_add_study_programs_and_skill_recommendations.sql)
- **Ringkasan Perubahan:**
  - Membuat tabel master non-PII `public.study_programs` (6 kolom, PK identity `study_programs_id_seq`, unique normalized `code` & `name`, trigger `on_study_programs_updated`).
  - Memperluas tabel eksisting `public.skills` dengan kolom `category`, `is_active`, `created_at`, `updated_at`, `skills_name_not_blank_check`, `skills_category_check` (8 kategori), `idx_skills_name_normalized`, `idx_skills_category_active`, serta trigger `on_skills_updated`.
  - Membuat tabel relasi rekomendasi `public.study_program_skills` (`(study_program_id, skill_id)` PK komposit, `priority` 1–3, FK `ON DELETE CASCADE`, index `idx_study_program_skills_skill_id`).
  - Menambahkan kolom `study_program_id BIGINT NULL` (`FK -> study_programs(id) ON DELETE RESTRICT`, index `idx_profiles_study_program_id`) pada `public.profiles` secara non-destruktif tanpa menghapus `profiles.study_program`.
  - Menambahkan `idx_profile_skills_skill_id` pada `public.profile_skills` (menutup temuan lama `unindexed_foreign_keys`).
  - Memperbarui fungsi `public.handle_new_user()` (`SECURITY DEFINER`, `SET search_path = ''`): mewajibkan program studi valid & aktif pada registrasi `provider = 'email'`, menolak inkonsistensi ketika `study_program_id` & `study_program` dikirim bersamaan tetapi tidak cocok, selalu menyimpan nama kanonik dari master `study_programs`, dan tetap kompatibel dengan OAuth.
  - Mengatur `REVOKE ALL` + `GRANT SELECT` untuk `anon, authenticated` serta RLS policy aktif (`is_active = true`) pada `study_programs`, `skills` (`Anyone can view active skills`), dan `study_program_skills`.
  - Memperbarui RLS `INSERT` policy pada `public.profile_skills` agar hanya mengizinkan penambahan `skills.is_active = true`.
- **Verifikasi:**
  - Tercatat di `supabase_migrations.schema_migrations` (`20261202120304`, panjang `9339`, MD5 `a12e7623e596766432c5951458bc1f36`, 100% cocok dengan file lokal).
  - Pengujian live `handle_new_user()` dalam transaksi `BEGIN ... ROLLBACK` lolos seluruh 5 skenario (email valid via ID, email mismatch ID vs nama ditolak `22023`, email nama fiktif ditolak `22023`, email tanpa prodi ditolak `22023`, OAuth Google tanpa prodi diizinkan).

---

### [2026-12-02] Seed 01: `01_seed_study_programs_and_skills.sql`
- **File SQL:** [01_seed_study_programs_and_skills.sql](./seeds/01_seed_study_programs_and_skills.sql)
- **Ringkasan Perubahan:**
  - Mengisi tepat 11 program studi awal TeamLab, 40 master skill pada 8 kategori, dan 82 relasi rekomendasi skill-program studi (seluruh 40/40 skill terpetakan) dengan `ON CONFLICT` yang idempoten.
  - Menjalankan backfill aman `public.profiles.study_program_id` dari `profiles.study_program` (setelah 11 program studi tersedia).
- **Verifikasi:**
  - Hasil eksekusi 1 & eksekusi ulang (uji idempotensi): `study_programs = 11`, `skills = 40` (8 kategori), `study_program_skills = 82`, `unmapped_skills = 0`, `inactive_sp = 0`, `inactive_skills = 0`, 0 duplikasi.

---

### [2026-12-02] `20261202120522_enforce_active_skills_in_create_team_rpc`
- **File SQL:** [20261202120522_enforce_active_skills_in_create_team_rpc.sql](./migrations/20261202120522_enforce_active_skills_in_create_team_rpc.sql)
- **Ringkasan Perubahan:**
  - Memperbarui `public.create_team_with_leader(...)` secara *in-place* (signature 9 parameter tetap sama, 0 overload) untuk memastikan seluruh `skill_ids` pada posisi tim wajib berstatus `skills.is_active = true` dan memisahkan validasi `jsonb_typeof(p_positions) <> 'array'` sebelum memanggil `jsonb_array_length(p_positions)`.
  - Mempertahankan `SECURITY DEFINER`, `SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon`, `GRANT EXECUTE TO authenticated`, serta isolasi `whatsapp_link` ke `public.team_private_contacts`.
- **Verifikasi:**
  - Tercatat di `supabase_migrations.schema_migrations` (`20261202120522`, panjang `9404`, MD5 `6259df582cafb4f63ec5bf5998299cd8`, 100% cocok dengan file lokal).
  - Pengujian live dalam transaksi `BEGIN ... ROLLBACK` lolos seluruh skenario: `p_positions` bukan array ditolak `22023`, skill aktif berhasil membuat tim + kontak privat + ketua + posisi + skill posisi secara atomik, skill nonaktif ditolak `23503`, `anon` hanya bisa membaca master data aktif dan ditolak (`42501`) pada `profiles` & `team_private_contacts`, `authenticated` dapat membaca tim `open` + `resource_link` dan tetap ditolak (`42501`) pada `team_private_contacts`.
  - Security Advisor: 3 info `0008` (*fail-closed* pada `applications`, `team_members`, `team_private_contacts`), 0 `0028` baru (hanya bawaan `rls_auto_enable`), 2 `0029` terkelola (`create_team_with_leader`, `get_team_position_capacities`) + 1 bawaan `rls_auto_enable`.
  - Performance Advisor: `0` `unindexed_foreign_keys` (termasuk `profile_skills_skill_id_fkey` yang kini telah terindeks), `0` `duplicate_index`, `0` `auth_rls_initplan`, dan 12 info `0005_unused_index` yang wajar untuk skema baru.

---

## Template Entri Changelog (Untuk Perubahan Berikutnya)

```markdown
### [YYYY-MM-DD] `YYYYMMDDHHMMSS_nama_migration`
- **File SQL:** [YYYYMMDDHHMMSS_nama_migration.sql](./migrations/YYYYMMDDHHMMSS_nama_migration.sql)
- **Ringkasan Perubahan:**
  - Jelaskan perubahan tabel/kolom/trigger/policy/seed yang diterapkan.
- **Verifikasi:**
  - Hasil pemeriksaan struktur, data, GRANT, RLS, dan Security/Performance Advisor.
```


---

## 2026-12-12 — Dashboard & Team Management
- **Migration `add_dashboard_notifications_and_application_rpcs`**: Menambahkan tabel `public.notifications`, policy `SELECT` terbatas pada `team_members` & `applications`, serta RPC `apply_to_team()` dan `review_application()`.
- **Migration `add_team_management_rpcs_and_leader_policy`**: Menambahkan policy `team_members_select_by_leader` serta RPC `get_team_private_contact_for_leader()`, `update_team_info()`, `update_team_status()`, `upsert_team_position()`, `delete_team_position()`, dan `manage_team_member()`.
