# Database Triggers — TeamLab

Daftar seluruh 14 trigger aktif pada schema `public` berdasarkan audit `pg_trigger`.

| Trigger | Tabel | Event | Function | Tujuan |
|---|---|---|---|---|
| `on_applications_enforce_deadline` | `applications` | `BEFORE INSERT` | `enforce_application_deadline()` | Menolak insert lamaran jika tim tidak `open` atau melewati `application_deadline`. |
| `on_applications_updated` | `applications` | `BEFORE UPDATE` | `handle_profile_updated_at()` | Memperbarui `updated_at = now()` otomatis. |
| `on_email_notification_logs_updated` | `email_notification_logs` | `BEFORE UPDATE` | `handle_profile_updated_at()` | Memperbarui `updated_at = now()` otomatis. |
| `on_profiles_updated` | `profiles` | `BEFORE UPDATE` | `handle_profile_updated_at()` | Memperbarui `updated_at = now()` otomatis. |
| `on_skills_updated` | `skills` | `BEFORE UPDATE` | `handle_profile_updated_at()` | Memperbarui `updated_at = now()` otomatis. |
| `on_study_programs_updated` | `study_programs` | `BEFORE UPDATE` | `handle_profile_updated_at()` | Memperbarui `updated_at = now()` otomatis. |
| `on_team_private_contacts_updated` | `team_private_contacts` | `BEFORE UPDATE` | `handle_profile_updated_at()` | Memperbarui `updated_at = now()` otomatis. |
| `on_teams_updated` | `teams` | `BEFORE UPDATE` | `handle_profile_updated_at()` | Memperbarui `updated_at = now()` otomatis. |
| `trg_guard_completed_team_update` | `teams` | `BEFORE UPDATE` | `guard_completed_team_update()` | Memblokir seluruh `UPDATE` pada tim berstatus `completed` (Final State). |
| `trg_guard_completed_team_goals` | `team_goals` | `BEFORE INSERT/UPDATE/DELETE` | `guard_completed_team_child_mutation()` | Mengunci mutasi `team_goals` saat tim `completed` (kecuali saat `delete_team` cascade). |
| `trg_guard_completed_team_positions` | `team_positions` | `BEFORE INSERT/UPDATE/DELETE` | `guard_completed_team_child_mutation()` | Mengunci mutasi `team_positions` saat tim `completed`. |
| `trg_guard_completed_team_members` | `team_members` | `BEFORE INSERT/UPDATE/DELETE` | `guard_completed_team_child_mutation()` | Mengunci mutasi `team_members` saat tim `completed`. |
| `trg_guard_completed_team_contacts` | `team_private_contacts` | `BEFORE INSERT/UPDATE/DELETE` | `guard_completed_team_child_mutation()` | Mengunci mutasi `team_private_contacts` saat tim `completed`. |
| `trg_guard_completed_team_invitations` | `team_invitations` | `BEFORE INSERT/UPDATE/DELETE` | `guard_completed_team_child_mutation()` | Mengunci mutasi `team_invitations` saat tim `completed`. |

> **Catatan Auth Trigger**: Trigger `on_auth_user_created` pada `auth.users` (`AFTER INSERT`) memanggil `public.handle_new_user()` untuk membuat baris profil baru otomatis di `public.profiles`.
