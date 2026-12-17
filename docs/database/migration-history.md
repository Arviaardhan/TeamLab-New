# Database Migration History — TeamLab

Perbandingan antara 27 migration yang **tercatat aktif di Supabase Live** (`supabase_migrations.schema_migrations`) dengan file SQL yang tersimpan di folder `database/migrations/` repository.

| No | Version (Live) | Nama Migration | Ada di Repository (`database/migrations/`) | Status di Supabase Live | Ringkasan Perubahan |
|---|---|---|---|---|---|
| 1 | `20261201152433` | `add_auth_profile_trigger` | Ya | Applied | Trigger `handle_new_user()` untuk `profiles`. |
| 2 | `20261201152502` | `add_profiles_updated_at_trigger` | Ya | Applied | Trigger `updated_at` pada `profiles`. |
| 3 | `20261201152536` | `add_profiles_skills_grants_and_rls_policies` | Ya | Applied | RLS & grants `profiles`, `skills`, `profile_skills`. |
| 4 | `20261201173208` | `create_team_core` | Ya | Applied | Tabel `teams`, `team_positions`, `position_skills`. |
| 5 | `20261201174232` | `create_membership_and_applications` | Ya | Applied | Tabel `team_members`, `applications`. |
| 6 | `20261201183853` | `add_team_contact_and_resource_links` | Ya | Applied | Tabel `team_private_contacts` & kolom `resource_link`. |
| 7 | `20261201183933` | `add_sprint1_rls_and_grants` | Ya | Applied | RLS & fail-closed grants Sprint 1. |
| 8 | `20261201184054` | `add_create_team_with_leader_rpc` | Ya | Applied | RPC atomik `create_team_with_leader()`. |
| 9 | `20261202120304` | `add_study_programs_and_skill_recommendations` | Ya | Applied | Tabel `study_programs`, `study_program_skills`. |
| 10 | `20261202120522` | `enforce_active_skills_in_create_team_rpc` | Ya | Applied | Validasi skill aktif pada `create_team_with_leader()`. |
| 11 | `20261211081654` | `add_team_goals_deadlines_and_role_description` | Belum tersimpan di repo | Applied | Tabel `team_goals`, split deadlines, `team_positions.description`. |
| 12 | `20261212093708` | `add_dashboard_notifications_and_application_rpcs` | Belum tersimpan di repo | Applied | Tabel `notifications`, `apply_to_team()`, `review_application()`. |
| 13 | `20261212094637` | `add_team_management_rpcs_and_leader_policy` | Belum tersimpan di repo | Applied | RPC Team Management (`update_team_info`, `manage_team_member`, dll.). |
| 14 | `20261212182700` | `add_email_notification_logs` | Belum tersimpan di repo | Applied | Tabel `email_notification_logs`. |
| 15 | `20261212183856` | `add_atomic_claim_email_notification_rpc` | Belum tersimpan di repo | Applied | RPC `claim_email_notification_job()`. |
| 16 | `20261213153455` | `grant_service_role_notify_new_application` | Belum tersimpan di repo | Applied | `GRANT SELECT/UPDATE` ke `service_role` untuk Edge Function. |
| 17 | `20261214122821` | `two_stage_recruitment_schema_and_rpcs` | Belum tersimpan di repo | Applied | `recruitment_finalized_at`, `team_invitations`, 6 RPC Two-Stage. |
| 18 | `20261214124443` | `expand_notifications_type_check` | Belum tersimpan di repo | Applied | Perluasan `notifications_type_check` (11 nilai). |
| 19 | `20261214140850` | `add_recruitment_email_logs` | Belum tersimpan di repo | Applied | Tabel `recruitment_email_logs` & `claim_recruitment_email_job()`. |
| 20 | `20261214143411` | `grant_service_role_select_team_members` | Belum tersimpan di repo | Applied | `GRANT SELECT ON team_members TO service_role`. |
| 21 | `20261214145612` | `allow_active_members_select_closed_teams` | Belum tersimpan di repo | Applied | `is_active_team_member()` & policy `teams_select_active_member`. |
| 22 | `20261215125735` | `add_same_institution_restriction` | Belum tersimpan di repo | Applied | Kolom `same_institution_only`, `can_view_open_team()`, update 4 RPC. |
| 23 | `20261215144949` | `add_team_achievements` | Ya (`20261215_add_team_achievements.sql`) | Applied | Tabel `team_achievements`, `upsert_team_achievement()`, `get_profile_achievements()`. |
| 24 | `20261215145004` | `require_achievement_proof_and_date` | Ya (`20261215_require_achievement_proof_and_date.sql`) | Applied | Wajib `proof_url` & `competition_date > competition_deadline`. |
| 25 | `20261215161023` | `completed_final_state_and_delete_team` | Ya (`20261215_completed_final_state_and_delete_team.sql`) | Applied | Penguncian Final State `completed`, trigger guard, `delete_team()`. |
| 26 | `20261217072316` | `member_readonly_access_and_whatsapp_rpc` | Ya (`20261217_member_readonly_access_and_whatsapp_rpc.sql`) | Applied | Policy rekan tim `active` & `get_team_private_contact_for_member()`. |
| 27 | `20261217133240` | `add_status_and_achievement_notifications` | Ya (`20261217_add_status_and_achievement_notifications.sql`) | Applied | Notifikasi status `closed`/`completed` & pencatatan/edit prestasi. |
