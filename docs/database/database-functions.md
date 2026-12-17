# Database Functions & RPC — TeamLab

Seluruh 31 fungsi aktual pada schema `public` (dikelompokkan berdasarkan domain). Seluruh RPC bisnis menggunakan `SECURITY DEFINER`, `SET search_path = ''`, validasi `auth.uid()`, dan `GRANT EXECUTE` terbatas.

## 1. Manajemen Tim & Posisi
| Fungsi | Parameter Utama | Return | Security | Tujuan & Dampak Tabel |
|---|---|---|---|---|
| `create_team_with_leader` | `p_name`, `p_description`, `p_competition_name`, `p_competition_category`, ..., `p_goals`, `p_same_institution_only` | `bigint` (`team_id`) | `DEFINER` | Membuat tim, goals, private contact, leader di `team_members`, posisi, dan `position_skills` secara atomik. |
| `update_team_info` | `p_team_id`, ..., `p_whatsapp_link`, `p_same_institution_only` | `jsonb` | `DEFINER` | Ketua mengubah info tim, goals, WA, dan batasan instansi (diblokir jika `completed`). |
| `update_team_status` | `p_team_id`, `p_status` | `jsonb` | `DEFINER` | Mengubah status `open`/`closed`/`completed`, mengunci `completed` sebagai final, cek `application_deadline` WIB, dan kirim notifikasi `team_update` ke anggota `active`. |
| `upsert_team_position` | `p_team_id`, `p_position_id`, `p_role_name`, `p_description`, `p_required_members`, `p_skill_ids` | `bigint` | `DEFINER` | Tambah/ubah posisi & skill tim (kapasitas >= anggota aktif). |
| `delete_team_position` | `p_team_id`, `p_position_id` | `boolean` | `DEFINER` | Menghapus posisi yang tidak memiliki anggota/lamaran. |
| `delete_team` | `p_team_id` | `jsonb` | `DEFINER` | Ketua menghapus tim permanen (`ON DELETE CASCADE`, 0 orphan). |
| `get_team_position_capacities` | `p_team_ids bigint[]` | `TABLE` | `DEFINER` | Menghitung `filled_slots` resmi (`member_status = 'active'`) & `remaining_slots`. |
| `is_team_accepting_applications` | `p_team_id` | `boolean` | `INVOKER` | Mengecek apakah tim masih `open` dan belum melewati `application_deadline`. |

## 2. Two-Stage Recruitment & Keanggotaan
| Fungsi | Parameter Utama | Return | Security | Tujuan & Dampak Tabel |
|---|---|---|---|---|
| `apply_to_team` | `p_team_id`, `p_position_id`, `p_message` | `bigint` (`app_id`) | `DEFINER` | Validasi deadline, `same_institution_only`, anti-duplikasi, slot → insert `applications` (`pending`) + `notifications`. |
| `screen_application` | `p_application_id`, `p_decision` (`shortlist`\|`reject`) | `jsonb` | `DEFINER` | Tahap 1: `shortlist` → `applications.status = 'shortlisted'` + masuk `team_members` (`waiting_assignment`); `reject` → `'rejected'`. |
| `withdraw_application` | `p_application_id` | `jsonb` | `DEFINER` | Pelamar membatalkan lamaran sebelum finalisasi (`withdrawn`). |
| `invite_candidate` | `p_team_id`, `p_invitee_id`, `p_suggested_position_id`, `p_message` | `bigint` | `DEFINER` | Ketua mengundang mahasiswa (validasi `same_institution_only`, anti-duplikat) → insert `team_invitations` + `notifications`. |
| `respond_to_invitation` | `p_invitation_id`, `p_decision` (`accept`\|`decline`) | `jsonb` | `DEFINER` | Kandidat menerima → masuk **Candidate Pool** (`waiting_assignment`), bukan langsung `active`. |
| `update_draft_assignment` | `p_team_id`, `p_profile_id`, `p_position_id` | `jsonb` | `DEFINER` | Memindahkan kandidat antara Candidate Pool (`waiting_assignment`) dan Draft (`provisional` + `position_id`) dengan `FOR UPDATE`. |
| `finalize_team_recruitment` | `p_team_id` | `jsonb` | `DEFINER` | Transaksi atomik: kunci tim & posisi, promosikan `provisional` → `active`, approve lamaran terpilih, reject sisa kandidat, batalkan undangan pending, tutup tim, kirim notifikasi. |
| `manage_team_member` | `p_team_id`, `p_member_id`, `p_action` (`move`\|`remove`), `p_new_position_id` | `jsonb` | `DEFINER` | Ketua memindahkan posisi anggota (cek kapasitas `FOR UPDATE`) atau mengeluarkan anggota (`removed`) + notifikasi. |
| `review_application` | `p_application_id`, `p_decision` | `jsonb` | `DEFINER` | RPC legacy One-Stage (tidak lagi dipakai frontend). |

## 3. Kontak Privat & Prestasi Kompetisi
| Fungsi | Parameter Utama | Return | Security | Tujuan |
|---|---|---|---|---|
| `get_team_private_contact_for_leader` | `p_team_id` | `text` | `DEFINER` | Mengembalikan `whatsapp_link` khusus Ketua Tim. |
| `get_team_private_contact_for_member` | `p_team_id` | `text` | `DEFINER` | Mengembalikan `whatsapp_link` untuk Ketua Tim atau anggota `active` tim yang sudah difinalisasi. |
| `upsert_team_achievement` | `p_team_id`, `p_competition_name`, `p_achievement_type`, `p_custom_label`, `p_competition_date`, `p_proof_url` | `jsonb` | `DEFINER` | Ketua mencatat/update hasil kompetisi saat tim `completed` (`competition_date > competition_deadline`, `proof_url` wajib) + notifikasi anggota `active`. |
| `get_profile_achievements` | `p_profile_id` | `TABLE` | `DEFINER` | Mengembalikan daftar prestasi publik anggota resmi (`member_status = 'active'`). |

## 4. Email Idempotensi, RLS Helpers, & Trigger Functions
- **Email Atomic Claim (`service_role` only)**: `claim_email_notification_job(...)`, `claim_recruitment_email_job(...)`.
- **RLS Helpers**: `is_active_team_member(p_team_id)`, `can_view_open_team(p_created_by, p_same_institution_only)`.
- **Trigger Functions**: `handle_new_user()`, `handle_profile_updated_at()`, `enforce_application_deadline()`, `guard_completed_team_update()`, `guard_completed_team_child_mutation()`, `rls_auto_enable()` (event trigger).
