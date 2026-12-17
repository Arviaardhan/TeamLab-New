# Database Constraints & Indexes — TeamLab

## 1. UNIQUE Constraints (Pencegahan Data Duplikat)
| Tabel | Constraint / Index | Kolom | Fungsi |
|---|---|---|---|
| `applications` | `applications_team_id_applicant_id_key` | `(team_id, applicant_id)` | Satu mahasiswa hanya bisa melamar 1 posisi dalam 1 tim (FR-06). |
| `team_members` | `team_members_team_id_profile_id_key` | `(team_id, profile_id)` | Mencegah duplikasi anggota/kandidat pada tim yang sama. |
| `team_positions` | `team_positions_team_id_id_key` | `(team_id, id)` | Mendukung FK komposit agar posisi selalu milik tim yang benar. |
| `team_invitations` | `team_invitations_pending_unique_idx` *(Partial Index)* | `(team_id, invitee_id) WHERE status = 'pending'` | Mencegah undangan ganda yang masih pending ke mahasiswa yang sama. |
| `team_achievements` | `team_achievements_team_id_key` | `(team_id)` | 1 tim hanya memiliki 1 catatan pencapaian (mencegah penghitungan `Wins` ganda). |
| `email_notification_logs` | `email_notification_logs_application_id_event_type_key` | `(application_id, event_type)` | Idempotensi email lamaran baru. |
| `recruitment_email_logs` | `recruitment_email_logs_unique` | `(team_id, recipient_user_id, event_type)` | Idempotensi email finalisasi rekrutmen. |

## 2. CHECK Constraints Penting
- **`teams`**:
  - `teams_status_check`: `status IN ('open', 'closed', 'completed')`.
  - `teams_deadlines_order_check`: `application_deadline <= competition_deadline`.
  - `teams_resource_link_check`: diawali `http://` atau `https://`.
  - Not-blank checks pada `name`, `description`, `competition_name`, `competition_category`.
- **`team_positions`**:
  - `team_positions_required_members_check`: `required_members > 0`.
  - `team_positions_description_length_check`: panjang `1..250` karakter.
- **`team_members`** *(Integritas Status & Kapasitas)*:
  - `team_members_status_check`: `member_status IN ('waiting_assignment', 'provisional', 'active', 'removed')`.
  - `team_members_role_status_consistency_check`:
    - `is_leader = true` → `member_status = 'active'` & `position_id IS NULL`.
    - `waiting_assignment` → `position_id IS NULL`.
    - `provisional` / `active` (non-leader) → `position_id IS NOT NULL`.
  - `team_members_finalized_at_check`: `waiting_assignment`/`provisional` wajib `finalized_at IS NULL`; `active` non-leader wajib `finalized_at IS NOT NULL`.
- **`applications`**:
  - `applications_status_check`: `status IN ('pending', 'shortlisted', 'selected', 'approved', 'rejected', 'withdrawn', 'accepted')`.
- **`team_invitations`**:
  - `team_invitations_not_self_check`: `inviter_id <> invitee_id`.
  - `team_invitations_status_check`: `status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')`.
- **`team_achievements`**:
  - `achievement_type IN ('juara_1','juara_2','juara_3','top_3','top_5','top_10','finalist','participant','other')`.
  - `team_achievements_custom_label_check`: `custom_achievement_label` wajib jika `other`, `NULL` jika bukan `other`.
- **`notifications`**:
  - `notifications_type_check`: 11 nilai (`application_received`, `application_accepted`, `application_rejected`, `application_shortlisted`, `team_invitation`, `invitation_accepted`, `invitation_declined`, `recruitment_approved`, `recruitment_rejected`, `member_joined`, `team_update`).

## 3. Indexes Tambahan
- `team_invitations_invitee_status_idx (invitee_id, status)`
- `team_invitations_team_status_idx (team_id, status)`
- `team_achievements_type_idx (achievement_type)`
