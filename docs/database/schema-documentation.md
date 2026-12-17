# Database Schema Documentation — TeamLab

Dokumentasi lengkap 17 tabel aktual pada schema `public` database Supabase TeamLab.

## 1. `public.profiles`
Menyimpan profil mahasiswa (terhubung 1:1 dengan `auth.users.id`).

| Kolom | Tipe Data | PK/FK | Nullable | Default | Constraint | Deskripsi |
|---|---|---|---|---|---|---|
| `id` | `uuid` | PK | NO | - | - | ID pengguna dari `auth.users.id`. |
| `first_name` | `text` | - | YES | - | - | Nama depan mahasiswa. |
| `last_name` | `text` | - | YES | - | - | Nama belakang mahasiswa. |
| `university` | `text` | - | YES | - | - | Universitas/instansi (dipakai untuk `same_institution_only`). |
| `study_program` | `text` | - | YES | - | - | Nama program studi. |
| `study_program_id` | `bigint` | FK | YES | - | `FK -> study_programs(id)` | ID master program studi. |
| `primary_skill` | `text` | - | YES | - | - | Fokus keahlian utama. |
| `primary_role` | `text` | - | YES | - | - | Peran utama mahasiswa. |
| `bio` | `text` | - | YES | - | - | Bio singkat mahasiswa. |
| `github_url` | `text` | - | YES | - | - | Tautan profil GitHub. |
| `linkedin_url` | `text` | - | YES | - | - | Tautan profil LinkedIn. |
| `portfolio_url` | `text` | - | YES | - | - | Tautan portofolio pribadi. |
| `created_at` | `timestamptz` | - | NO | `now()` | - | Waktu pembuatan profil. |
| `updated_at` | `timestamptz` | - | NO | `now()` | Trigger `on_profiles_updated` | Waktu pembaruan terakhir. |

## 2. `public.study_programs` & `public.skills` & Pivot Master
- **`study_programs`**: `id` (`bigint` PK), `name` (`text` NOT NULL UNIQUE), `is_active` (`boolean` DEFAULT `true`), `created_at`, `updated_at`.
- **`skills`**: `id` (`bigint` PK), `name` (`text` NOT NULL UNIQUE), `category` (`text`), `is_active` (`boolean` DEFAULT `true`), `created_at`, `updated_at`.
- **`study_program_skills`**: `study_program_id` (`bigint` PK/FK), `skill_id` (`bigint` PK/FK).
- **`profile_skills`**: `profile_id` (`uuid` PK/FK), `skill_id` (`bigint` PK/FK).

## 3. `public.teams`
Menyimpan data inti tim kompetisi.

| Kolom | Tipe Data | PK/FK | Nullable | Default | Constraint | Deskripsi |
|---|---|---|---|---|---|---|
| `id` | `bigint` | PK | NO | identity | - | ID unik tim. |
| `created_by` | `uuid` | FK | NO | - | `FK -> profiles(id)` | Ketua Tim (pembuat tim). |
| `name` | `text` | - | NO | - | NOT BLANK | Nama tim. |
| `description` | `text` | - | NO | - | NOT BLANK | Deskripsi proyek tim. |
| `competition_name` | `text` | - | NO | - | NOT BLANK | Nama kompetisi. |
| `competition_category` | `text` | - | NO | - | NOT BLANK | Kategori kompetisi. |
| `registration_link` | `text` | - | YES | - | URL opsional | Tautan pendaftaran kompetisi. |
| `resource_link` | `text` | - | YES | - | `^https?://` | Tautan guidebook / resource. |
| `deadline` | `timestamptz` | - | YES | - | - | Deadline legacy (kompatibilitas). |
| `competition_deadline` | `date` | - | YES | - | `>= application_deadline` | Batas waktu lomba. |
| `application_deadline` | `date` | - | YES | - | `<= competition_deadline` | Batas waktu pengajuan lamaran. |
| `status` | `text` | - | NO | `'open'` | `IN ('open','closed','completed')` | Status tim (`completed` = final). |
| `same_institution_only` | `boolean` | - | NO | `false` | - | Pembatasan khusus satu instansi. |
| `recruitment_finalized_at` | `timestamptz` | - | YES | - | - | Timestamp finalisasi rekrutmen. |
| `created_at` | `timestamptz` | - | NO | `now()` | - | Waktu pembuatan tim. |
| `updated_at` | `timestamptz` | - | NO | `now()` | Trigger `on_teams_updated` | Waktu pembaruan terakhir. |

## 4. `public.team_goals`, `public.team_private_contacts`, `public.team_positions`, `public.position_skills`
- **`team_goals`**: `id` (`bigint` PK), `team_id` (`bigint` FK), `goal_text` (`text` NOT NULL), `sort_order` (`smallint` NOT NULL).
- **`team_private_contacts`**: `team_id` (`bigint` PK/FK -> `teams(id)`), `whatsapp_link` (`text` NOT NULL), `created_at`, `updated_at`. *(Fail-closed: hanya diakses via RPC)*.
- **`team_positions`**: `id` (`bigint` PK), `team_id` (`bigint` FK), `role_name` (`text` NOT NULL), `description` (`text` CHECK `<= 250 chars`), `required_members` (`integer` CHECK `> 0`), `UNIQUE (team_id, id)`.
- **`position_skills`**: `position_id` (`bigint` PK/FK), `skill_id` (`bigint` PK/FK).

## 5. `public.team_members`
Menyimpan Ketua Tim, kandidat Candidate Pool (`waiting_assignment`), Draft (`provisional`), Anggota Resmi (`active`), dan status keluar (`removed`).

| Kolom | Tipe Data | PK/FK | Nullable | Default | Constraint | Deskripsi |
|---|---|---|---|---|---|---|
| `id` | `bigint` | PK | NO | identity | - | ID baris keanggotaan. |
| `team_id` | `bigint` | FK | NO | - | `UNIQUE (team_id, profile_id)` | ID tim. |
| `profile_id` | `uuid` | FK | NO | - | `FK -> profiles(id)` | ID mahasiswa. |
| `position_id` | `bigint` | FK | YES | - | Composite FK `(team_id, position_id)` | ID posisi (NULL untuk leader & `waiting_assignment`). |
| `is_leader` | `boolean` | - | NO | `false` | Consistency CHECK | Penanda Ketua Tim. |
| `member_status` | `text` | - | NO | - | `IN ('waiting_assignment','provisional','active','removed')` | Status keanggotaan/tahap rekrutmen. |
| `finalized_at` | `timestamptz` | - | YES | - | `finalized_at` CHECK | Terisi saat resmi menjadi `active`. |

## 6. `public.applications` & `public.team_invitations`
- **`applications`**: `id` (`bigint` PK), `team_id` (`bigint` FK), `position_id` (`bigint` FK), `applicant_id` (`uuid` FK), `message` (`text`), `status` (`text` CHECK `IN ('pending','shortlisted','selected','approved','rejected','withdrawn','accepted')`), `created_at`, `updated_at`. `UNIQUE (team_id, applicant_id)`.
- **`team_invitations`**: `id` (`bigint` PK), `team_id` (`bigint` FK), `inviter_id` (`uuid` FK), `invitee_id` (`uuid` FK), `suggested_position_id` (`bigint` FK), `message` (`text`), `status` (`text` CHECK `IN ('pending','accepted','declined','cancelled','expired')`), `created_at`, `responded_at`. CHECK `inviter_id <> invitee_id`, Partial Unique Index `(team_id, invitee_id) WHERE status = 'pending'`.

## 7. `public.team_achievements`
Menyimpan 1 catatan prestasi per tim yang sudah `completed`.

| Kolom | Tipe Data | PK/FK | Nullable | Default | Constraint | Deskripsi |
|---|---|---|---|---|---|---|
| `id` | `bigint` | PK | NO | identity | - | ID prestasi. |
| `team_id` | `bigint` | FK/UK | NO | - | `UNIQUE`, `ON DELETE CASCADE` | 1 tim = 1 catatan prestasi. |
| `competition_name` | `text` | - | NO | - | NOT BLANK | Nama kompetisi. |
| `achievement_type` | `text` | - | NO | - | 9 nilai valid (`juara_1`..`other`) | Hanya `juara_1` menambah `Wins`. |
| `custom_achievement_label` | `text` | - | YES | - | Wajib jika `other` | Label kustom. |
| `competition_date` | `date` | - | YES | - | Validasi `> competition_deadline` di RPC | Tanggal kompetisi. |
| `proof_url` | `text` | - | YES | - | `^https?://` (wajib di RPC) | Tautan bukti/pengumuman. |
| `recorded_by` | `uuid` | FK | NO | - | `FK -> profiles(id)` | Diisi dari `auth.uid()`. |
| `created_at` / `updated_at` | `timestamptz` | - | NO | `now()` | - | Audit waktu pencatatan & edit. |

## 8. `public.notifications`, `public.email_notification_logs`, `public.recruitment_email_logs`
- **`notifications`**: `id`, `user_id` (`uuid`), `type` (11 nilai CHECK valid), `title`, `message`, `related_team_id`, `related_application_id`, `action_url`, `is_read` (`boolean` DEFAULT `false`), `read_at`, `created_at`.
- **`email_notification_logs`**: Log idempotensi email lamaran baru (`UNIQUE (application_id, event_type)`), status `pending`/`sent`/`failed`, `provider_message_id`, `attempt_count`.
- **`recruitment_email_logs`**: Log idempotensi email finalisasi rekrutmen (`UNIQUE (team_id, recipient_user_id, event_type)`), mendukung pelamar maupun kandidat invitation.
