# Row Level Security (RLS) Policies — TeamLab

Seluruh 17 tabel pada schema `public` mengaktifkan **Row Level Security (`ENABLE ROW LEVEL SECURITY`)**. Tidak ada tabel yang menonaktifkan RLS.

## 1. Daftar Policy RLS Aktif (23 Policies)

| Tabel | Policy Name | Command | Role | Ringkasan USING / WITH CHECK | Tujuan |
|---|---|---|---|---|---|
| `applications` | `applications_select_applicant_or_leader` | `SELECT` | `authenticated` | `applicant_id = auth.uid()` OR pembuat tim | Hanya pelamar dan ketua tim yang bisa melihat lamaran. |
| `notifications` | `notifications_select_own` | `SELECT` | `authenticated` | `user_id = auth.uid()` | User hanya membaca notifikasi miliknya. |
| `notifications` | `notifications_update_own` | `UPDATE` | `authenticated` | `user_id = auth.uid()` | User hanya menandai `is_read` notifikasinya sendiri. |
| `position_skills` | `Authenticated users can view position skills of visible teams` | `SELECT` | `authenticated` | Tim `open` atau milik sendiri | Membaca skill posisi tim yang terlihat. |
| `profile_skills` | `Authenticated users can view profile skills` | `SELECT` | `authenticated` | `true` | Menampilkan skill di Explore Talent & Profile. |
| `profile_skills` | `Users can add skills to their own profile` | `INSERT` | `authenticated` | `auth.uid() = profile_id` & skill aktif | User menambah skill ke profil sendiri. |
| `profile_skills` | `Users can delete skills from their own profile` | `DELETE` | `authenticated` | `auth.uid() = profile_id` | User menghapus skill profil sendiri. |
| `profiles` | `Authenticated users can view all profiles` | `SELECT` | `authenticated` | `true` | Direktori mahasiswa (Explore Talent). |
| `profiles` | `Users can insert their own profile` | `INSERT` | `authenticated` | `auth.uid() = id` | Pembuatan profil sendiri. |
| `profiles` | `Users can update their own profile` | `UPDATE` | `authenticated` | `auth.uid() = id` | Edit profil sendiri saja. |
| `skills` | `Anyone can view active skills` | `SELECT` | `anon, authenticated` | `is_active = true` | Master skill aktif untuk Register & Filter. |
| `study_program_skills` | `Anyone can view active study program skills` | `SELECT` | `anon, authenticated` | Prodi & skill aktif | Rekomendasi skill per program studi. |
| `study_programs` | `Anyone can view active study programs` | `SELECT` | `anon, authenticated` | `is_active = true` | Master program studi aktif. |
| `team_achievements` | `team_achievements_select_authenticated` | `SELECT` | `authenticated` | `true` | Prestasi publik tim untuk profil mahasiswa. |
| `team_goals` | `Authenticated users can view goals of visible teams` | `SELECT` | `authenticated` | Tim `open` atau milik sendiri | Menampilkan tujuan tim. |
| `team_invitations` | `team_invitations_select_invitee` | `SELECT` | `authenticated` | `invitee_id = auth.uid()` | Kandidat melihat undangan masuk. |
| `team_invitations` | `team_invitations_select_leader` | `SELECT` | `authenticated` | Pembuat tim | Ketua melihat undangan yang dikirim. |
| `team_members` | `team_members_select_own` | `SELECT` | `authenticated` | `profile_id = auth.uid()` | User melihat keanggotaannya sendiri. |
| `team_members` | `team_members_select_by_leader` | `SELECT` | `authenticated` | Pembuat tim | Ketua melihat seluruh anggota & pool timnya. |
| `team_members` | `team_members_select_by_active_member` | `SELECT` | `authenticated` | `member_status = 'active' AND is_active_team_member(team_id)` | Anggota resmi melihat rekan tim resminya (read-only). |
| `team_positions` | `Authenticated users can view positions of visible teams` | `SELECT` | `authenticated` | Tim `open` atau milik sendiri | Menampilkan posisi tim. |
| `teams` | `Authenticated users can view open or own teams` | `SELECT` | `authenticated` | `created_by = auth.uid()` OR (`status = 'open'` AND `can_view_open_team(...)`) | Menegakkan visibilitas tim & `same_institution_only`. |
| `teams` | `teams_select_active_member` | `SELECT` | `authenticated` | `is_active_team_member(id)` | Anggota resmi tetap dapat melihat tim `closed`/`completed`. |

## 2. Tabel Fail-Closed (Tanpa Policy Frontend)
- **`team_private_contacts`**, **`email_notification_logs`**, dan **`recruitment_email_logs`**: Tidak memiliki policy `SELECT`/`INSERT`/`UPDATE`/`DELETE` untuk `anon` maupun `authenticated`. Akses hanya melalui `SECURITY DEFINER` RPC atau `service_role` di Edge Functions.

## 3. Helper Functions untuk RLS (Anti-Rekursi)
1. `public.is_active_team_member(p_team_id bigint)` (`SECURITY DEFINER`, `STABLE`, `SET search_path = ''`) — mencegah *infinite recursion* antara `teams` dan `team_members`.
2. `public.can_view_open_team(p_created_by uuid, p_same_institution_only boolean)` (`SECURITY DEFINER`, `STABLE`, `SET search_path = ''`) — membandingkan `lower(btrim(university))` secara aman di level database.
