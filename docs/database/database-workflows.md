# Business Process Database Workflows — TeamLab

## A. User Register & Profile
```mermaid
flowchart LR
    A["Supabase Auth signUp (OTP)"] --> B["INSERT auth.users"]
    B --> C["Trigger on_auth_user_created"]
    C --> D["handle_new_user()"]
    D --> E["INSERT public.profiles"]
    E --> F["INSERT public.profile_skills"]
```

## B. Create Team
```mermaid
flowchart LR
    A["Frontend CreateTeam"] --> B["RPC create_team_with_leader()"]
    B --> C["INSERT teams (status=open)"]
    C --> D["INSERT team_goals (1..7)"]
    D --> E["INSERT team_private_contacts"]
    E --> F["INSERT team_members (is_leader=true, active)"]
    F --> G["INSERT team_positions & position_skills"]
```

## C. Apply to Team
```mermaid
flowchart LR
    A["Pelamar klik Send Application"] --> B["RPC apply_to_team()"]
    B --> C{"Validasi deadline, same_institution_only, unik, slot?"}
    C -- Valid --> D["INSERT applications (pending)"]
    D --> E["INSERT notifications (application_received)"]
    E --> F["Edge Function notify-new-application (non-blocking)"]
    F --> G["claim_email_notification_job() -> Resend API"]
```

## D. Screening Lamaran (Stage 1)
```mermaid
flowchart LR
    A["Ketua klik Shortlist / Reject"] --> B["RPC screen_application()"]
    B -- shortlist --> C["UPDATE applications = shortlisted"]
    C --> D["UPSERT team_members (waiting_assignment)"]
    D --> E["INSERT notifications (application_shortlisted)"]
    B -- reject --> F["UPDATE applications = rejected"]
    F --> G["INSERT notifications (application_rejected)"]
```

## E. Invitation Candidate
```mermaid
flowchart LR
    A["Ketua klik Invite to Team"] --> B["RPC invite_candidate()"]
    B --> C["INSERT team_invitations (pending)"]
    C --> D["INSERT notifications (team_invitation)"]
    D --> E["Kandidat: respond_to_invitation()"]
    E -- accept --> F["UPDATE team_invitations = accepted"]
    F --> G["UPSERT team_members (waiting_assignment / Candidate Pool)"]
    E -- decline --> H["UPDATE team_invitations = declined"]
```

## F. Candidate Pool & Draft Team Composition
```mermaid
flowchart LR
    A["Candidate Pool (waiting_assignment)"] -- "Assign Role" --> B["RPC update_draft_assignment(pos_id)"]
    B --> C["FOR UPDATE team_positions (cek kapasitas)"]
    C --> D["UPDATE team_members = provisional + position_id"]
    D --> E["UPDATE applications = selected"]
    D -- "Return to Pool (pos_id = NULL)" --> A
```

## G. Finalize Recruitment (Atomik)
```mermaid
flowchart LR
    A["Two-Step Confirmation"] --> B["RPC finalize_team_recruitment()"]
    B --> C["FOR UPDATE teams & team_positions"]
    C --> D["provisional -> active + finalized_at"]
    D --> E["applications terpilih -> approved"]
    E --> F["sisa pending/shortlisted -> rejected & pool -> removed"]
    F --> G["pending invitations -> cancelled"]
    G --> H["teams.status = closed + recruitment_finalized_at"]
    H --> I["INSERT notifications (approved & rejected)"]
```

## H. Team Status Closed / Completed
```mermaid
flowchart LR
    A["Ketua ubah status"] --> B["RPC update_team_status()"]
    B --> C{"OLD.status = completed?"}
    C -- Ya --> D["Tolak (Final State)"]
    C -- Tidak --> E{"p_status = open & lewat application_deadline?"}
    E -- Ya --> F["Tolak"]
    E -- Tidak --> G["UPDATE teams.status"]
    G --> H["INSERT notifications (team_update) ke anggota active"]
```

## I. Competition Achievement
```mermaid
flowchart LR
    A["Ketua isi Hasil Kompetisi"] --> B["RPC upsert_team_achievement()"]
    B --> C{"status = completed & date > competition_deadline & proof_url valid?"}
    C -- Valid --> D["UPSERT team_achievements (recorded_by = auth.uid())"]
    D --> E["INSERT notifications (team_update) ke anggota active"]
    E --> F["Profile: get_profile_achievements() -> hitung Wins (juara_1)"]
```

## J. Delete Team
```mermaid
flowchart LR
    A["Ketua konfirmasi Delete Team"] --> B["RPC delete_team()"]
    B --> C["Validasi created_by = auth.uid()"]
    C --> D["SET LOCAL teamlab.deleting_team = '1'"]
    D --> E["DELETE FROM teams (ON DELETE CASCADE semua tabel turunan)"]
```
