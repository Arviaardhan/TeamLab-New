# Database Relationships — TeamLab

Daftar seluruh relasi Foreign Key aktual pada schema `public` beserta kardinalitas dan aturan `ON DELETE`.

| Tabel Asal | Kolom FK | Tabel Tujuan | Kolom Referensi | Kardinalitas | ON DELETE | Fungsi Relasi |
|---|---|---|---|---|---|---|
| `profiles` | `study_program_id` | `study_programs` | `id` | N:1 | `RESTRICT` | Program studi resmi mahasiswa. |
| `study_program_skills` | `study_program_id` | `study_programs` | `id` | N:M (pivot) | `CASCADE` | Pemetaan rekomendasi skill per prodi. |
| `study_program_skills` | `skill_id` | `skills` | `id` | N:M (pivot) | `CASCADE` | Pemetaan skill master pada prodi. |
| `profile_skills` | `profile_id` | `profiles` | `id` | N:M (pivot) | `CASCADE` | Daftar keahlian yang dimiliki mahasiswa. |
| `profile_skills` | `skill_id` | `skills` | `id` | N:M (pivot) | `CASCADE` | Referensi ke master skill. |
| `teams` | `created_by` | `profiles` | `id` | N:1 | `RESTRICT` | Identitas Ketua Tim (pembuat tim). |
| `team_goals` | `team_id` | `teams` | `id` | N:1 | `CASCADE` | Daftar target/tujuan tim (1–7 poin). |
| `team_private_contacts` | `team_id` | `teams` | `id` | 1:1 | `CASCADE` | Tautan WhatsApp privat milik tim. |
| `team_positions` | `team_id` | `teams` | `id` | N:1 | `CASCADE` | Posisi/role yang dibutuhkan tim. |
| `position_skills` | `position_id` | `team_positions` | `id` | N:M (pivot) | `CASCADE` | Keahlian wajib untuk suatu posisi. |
| `position_skills` | `skill_id` | `skills` | `id` | N:M (pivot) | `CASCADE` | Referensi ke master skill. |
| `team_members` | `team_id` | `teams` | `id` | N:1 | `CASCADE` | Keanggotaan/kandidat pada tim. |
| `team_members` | `profile_id` | `profiles` | `id` | N:1 | `CASCADE` | Mahasiswa yang tergabung di tim/pool. |
| `team_members` | `(team_id, position_id)` | `team_positions` | `(team_id, id)` | N:1 (komposit) | `NO ACTION` | Menjamin posisi yang ditempati benar-benar milik tim tersebut. |
| `applications` | `team_id` | `teams` | `id` | N:1 | `CASCADE` | Tim tujuan lamaran. |
| `applications` | `applicant_id` | `profiles` | `id` | N:1 | `CASCADE` | Mahasiswa pelamar. |
| `applications` | `(team_id, position_id)` | `team_positions` | `(team_id, id)` | N:1 (komposit) | `NO ACTION` | Menjamin posisi dilamar milik tim yang sama. |
| `team_invitations` | `team_id` | `teams` | `id` | N:1 | `CASCADE` | Tim yang mengundang kandidat. |
| `team_invitations` | `inviter_id` | `profiles` | `id` | N:1 | `CASCADE` | Ketua tim pengundang. |
| `team_invitations` | `invitee_id` | `profiles` | `id` | N:1 | `CASCADE` | Mahasiswa yang diundang. |
| `team_invitations` | `suggested_position_id` | `team_positions` | `id` | N:1 | `SET NULL` | Saran posisi (opsional) saat mengundang. |
| `team_achievements` | `team_id` | `teams` | `id` | 1:1 (`UNIQUE`) | `CASCADE` | Catatan prestasi kompetisi per tim. |
| `team_achievements` | `recorded_by` | `profiles` | `id` | N:1 | `NO ACTION` | Ketua tim pencatat prestasi. |
| `notifications` | `related_team_id` | `teams` | `id` | N:1 | `CASCADE` | Konteks tim pada notifikasi. |
| `notifications` | `related_application_id` | `applications` | `id` | N:1 | `CASCADE` | Konteks lamaran pada notifikasi. |
| `email_notification_logs` | `application_id` | `applications` | `id` | N:1 | `CASCADE` | Log idempotensi email lamaran baru. |
| `recruitment_email_logs` | `team_id` | `teams` | `id` | N:1 | `CASCADE` | Log idempotensi email finalisasi rekrutmen. |
| `recruitment_email_logs` | `recipient_user_id` | `profiles` | `id` | N:1 | `CASCADE` | Penerima email hasil finalisasi. |

## Ringkasan Aturan `ON DELETE`
- **`CASCADE`**: Digunakan pada seluruh entitas turunan tim (`team_goals`, `team_positions`, `position_skills`, `team_members`, `applications`, `team_invitations`, `team_private_contacts`, `team_achievements`, `notifications`, `recruitment_email_logs`) sehingga pemanggilan `delete_team()` tidak meninggalkan *orphan record*.
- **`SET NULL`**: Digunakan pada `team_invitations.suggested_position_id` agar penghapusan posisi tidak membatalkan riwayat undangan.
- **`RESTRICT`**: Digunakan pada `teams.created_by` dan `profiles.study_program_id` untuk melindungi integritas pemilik tim dan master program studi.
- **`NO ACTION`**: Digunakan pada FK komposit `(team_id, position_id)` pada `applications` dan `team_members` agar posisi yang masih memiliki anggota/riwayat lamaran tidak bisa dihapus sembarangan.
