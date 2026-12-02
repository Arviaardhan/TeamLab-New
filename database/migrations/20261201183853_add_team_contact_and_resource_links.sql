-- ============================================================
-- TeamLab Migration: Add Team Contact & Resource Links
-- Scope :
--   1. Menambahkan kolom opsional resource_link pada public.teams
--      (terbaca oleh pengguna yang berhak melihat tim).
--   2. Memisahkan whatsapp_link ke tabel privat 1:1 public.team_private_contacts
--      agar whatsapp_link ("Only visible to approved team members") MUSTAHIL
--      bocor melalui SELECT umum public.teams, sekaligus menjaga kompatibilitas
--      penuh dengan Supabase Data API (select('*') & nested joins pada public.teams).
--   3. Mengaktifkan RLS pada public.team_private_contacts tanpa GRANT/policy (fail-closed).
-- ============================================================

-- 1. Tambahkan kolom resource_link pada public.teams (tetap dapat dibaca pada detail tim visible)
ALTER TABLE public.teams
  ADD COLUMN resource_link text,
  ADD CONSTRAINT teams_resource_link_check
    CHECK (
      resource_link IS NULL
      OR (length(btrim(resource_link)) > 0 AND btrim(resource_link) ~* '^https?://')
    );

-- 2. Tabel privat 1:1 public.team_private_contacts untuk menyimpan whatsapp_link secara terisolasi
-- Catatan:
-- - team_id adalah PRIMARY KEY sekaligus FK ke public.teams(id) ON DELETE CASCADE,
--   sehingga menjamin relasi 1:1 dan otomatis terindeks (0 unindexed_foreign_keys).
-- - Baris hanya dibuat jika tim memiliki whatsapp_link (NOT NULL + wajib skema http:// atau https://).
-- - Menggunakan kembali fungsi eksisting public.handle_profile_updated_at() untuk updated_at.
CREATE TABLE public.team_private_contacts (
  team_id bigint NOT NULL,
  whatsapp_link text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT team_private_contacts_pkey PRIMARY KEY (team_id),
  CONSTRAINT team_private_contacts_team_id_fkey
    FOREIGN KEY (team_id)
    REFERENCES public.teams (id)
    ON DELETE CASCADE,
  CONSTRAINT team_private_contacts_whatsapp_link_check
    CHECK (
      length(btrim(whatsapp_link)) > 0
      AND btrim(whatsapp_link) ~* '^https?://'
    )
);

CREATE TRIGGER on_team_private_contacts_updated
  BEFORE UPDATE ON public.team_private_contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_profile_updated_at();

-- 3. Aktifkan RLS & cabut seluruh privilege dari PUBLIC, anon, dan authenticated (fail-closed penuh)
-- Catatan:
-- - REVOKE ALL PRIVILEGES mencabut seluruh privilege (SELECT, INSERT, UPDATE, DELETE,
--   TRUNCATE, REFERENCES, TRIGGER) dari PUBLIC, anon, dan authenticated tanpa mengandalkan default ACL.
-- - Hak akses pemilik tabel (postgres) tetap utuh, sehingga RPC SECURITY DEFINER
--   public.create_team_with_leader() tetap dapat melakukan INSERT ke tabel ini secara terotorisasi.
ALTER TABLE public.team_private_contacts ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.team_private_contacts
FROM PUBLIC, anon, authenticated;
