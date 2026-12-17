# Entity Relationship Diagram (ERD) — TeamLab

Diagram di bawah menggunakan notasi **Crow's Foot** berdasarkan Foreign Key aktual pada database Supabase TeamLab (`public` + `auth.users`).

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 (trigger handle_new_user)"
    STUDY_PROGRAMS ||--o{ PROFILES : "study_program_id"
    STUDY_PROGRAMS ||--o{ STUDY_PROGRAM_SKILLS : "study_program_id"
    SKILLS ||--o{ STUDY_PROGRAM_SKILLS : "skill_id"

    PROFILES ||--o{ PROFILE_SKILLS : "profile_id"
    SKILLS ||--o{ PROFILE_SKILLS : "skill_id"

    PROFILES ||--o{ TEAMS : "created_by (Ketua Tim)"
    TEAMS ||--o{ TEAM_GOALS : "team_id"
    TEAMS ||--o| TEAM_PRIVATE_CONTACTS : "team_id (1:1)"
    TEAMS ||--o| TEAM_ACHIEVEMENTS : "team_id (1:1)"
    PROFILES ||--o{ TEAM_ACHIEVEMENTS : "recorded_by"

    TEAMS ||--o{ TEAM_POSITIONS : "team_id"
    TEAM_POSITIONS ||--o{ POSITION_SKILLS : "position_id"
    SKILLS ||--o{ POSITION_SKILLS : "skill_id"

    TEAMS ||--o{ TEAM_MEMBERS : "team_id"
    PROFILES ||--o{ TEAM_MEMBERS : "profile_id"
    TEAM_POSITIONS |o--o{ TEAM_MEMBERS : "position_id (nullable)"

    TEAMS ||--o{ APPLICATIONS : "team_id"
    PROFILES ||--o{ APPLICATIONS : "applicant_id"
    TEAM_POSITIONS ||--o{ APPLICATIONS : "(team_id, position_id)"

    TEAMS ||--o{ TEAM_INVITATIONS : "team_id"
    PROFILES ||--o{ TEAM_INVITATIONS : "inviter_id"
    PROFILES ||--o{ TEAM_INVITATIONS : "invitee_id"
    TEAM_POSITIONS |o--o{ TEAM_INVITATIONS : "suggested_position_id"

    TEAMS |o--o{ NOTIFICATIONS : "related_team_id"
    APPLICATIONS |o--o{ NOTIFICATIONS : "related_application_id"

    APPLICATIONS ||--o{ EMAIL_NOTIFICATION_LOGS : "application_id"
    TEAMS ||--o{ RECRUITMENT_EMAIL_LOGS : "team_id"
    PROFILES ||--o{ RECRUITMENT_EMAIL_LOGS : "recipient_user_id"

    PROFILES {
        uuid id PK
        text first_name
        text last_name
        text university
        text study_program
        bigint study_program_id FK
        text primary_skill
        text primary_role
    }

    TEAMS {
        bigint id PK
        uuid created_by FK
        text name
        text competition_name
        text competition_category
        text status
        boolean same_institution_only
        date application_deadline
        date competition_deadline
        timestamptz recruitment_finalized_at
    }

    TEAM_POSITIONS {
        bigint id PK
        bigint team_id FK
        text role_name
        text description
        integer required_members
    }

    TEAM_MEMBERS {
        bigint id PK
        bigint team_id FK
        uuid profile_id FK
        bigint position_id FK
        boolean is_leader
        text member_status
        timestamptz finalized_at
    }

    APPLICATIONS {
        bigint id PK
        bigint team_id FK
        bigint position_id FK
        uuid applicant_id FK
        text message
        text status
    }

    TEAM_INVITATIONS {
        bigint id PK
        bigint team_id FK
        uuid inviter_id FK
        uuid invitee_id FK
        bigint suggested_position_id FK
        text status
    }

    TEAM_ACHIEVEMENTS {
        bigint id PK
        bigint team_id UK, FK
        text competition_name
        text achievement_type
        date competition_date
        text proof_url
        uuid recorded_by FK
    }

    NOTIFICATIONS {
        bigint id PK
        uuid user_id
        text type
        text title
        boolean is_read
        bigint related_team_id FK
        bigint related_application_id FK
    }
```
