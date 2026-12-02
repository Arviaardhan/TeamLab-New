-- ============================================================
-- TeamLab Seed 01: 11 Program Studi, 40 Master Skill (8 Kategori), 82 Pemetaan Rekomendasi
-- Idempoten: aman dijalankan ulang tanpa duplikasi maupun error.
-- ============================================================

-- 1. Seed tepat 11 Program Studi (seluruhnya is_active = true)
INSERT INTO public.study_programs (code, name, is_active)
VALUES
  ('SI',   'Sistem Informasi', true),
  ('TI',   'Teknik Informatika', true),
  ('MNJ',  'Manajemen', true),
  ('AKT',  'Akuntansi', true),
  ('TE',   'Teknik Elektro', true),
  ('TM',   'Teknik Mesin', true),
  ('TS',   'Teknik Sipil', true),
  ('PGSD', 'Pendidikan Guru Sekolah Dasar', true),
  ('PSI',  'Psikologi', true),
  ('IKOM', 'Ilmu Komunikasi', true),
  ('IHK',  'Ilmu Hukum', true)
ON CONFLICT DO NOTHING;

-- 2. Seed tepat 40 Master Skill (8 Kategori Konsisten, seluruhnya is_active = true)
INSERT INTO public.skills (name, category, is_active)
VALUES
  -- Teknologi & Pengembangan (7)
  ('Frontend Development', 'Teknologi & Pengembangan', true),
  ('Backend Development', 'Teknologi & Pengembangan', true),
  ('Mobile App Development', 'Teknologi & Pengembangan', true),
  ('Database Management', 'Teknologi & Pengembangan', true),
  ('Cybersecurity', 'Teknologi & Pengembangan', true),
  ('Cloud Computing & DevOps', 'Teknologi & Pengembangan', true),
  ('Software Testing & QA', 'Teknologi & Pengembangan', true),

  -- Data & Sistem (5)
  ('Data Analysis', 'Data & Sistem', true),
  ('Machine Learning & AI', 'Data & Sistem', true),
  ('System Analysis & Design', 'Data & Sistem', true),
  ('Microsoft Excel & Spreadsheet', 'Data & Sistem', true),
  ('Business Intelligence & Visualization', 'Data & Sistem', true),

  -- Desain & Kreatif (5)
  ('UI/UX Design', 'Desain & Kreatif', true),
  ('Desain Grafis & Ilustrasi', 'Desain & Kreatif', true),
  ('Video Editing & Motion Graphics', 'Desain & Kreatif', true),
  ('Fotografi & Videografi', 'Desain & Kreatif', true),
  ('Prototyping & Wireframing', 'Desain & Kreatif', true),

  -- Bisnis & Keuangan (6)
  ('Business Plan & Pitching', 'Bisnis & Keuangan', true),
  ('Financial Modeling & Budgeting', 'Bisnis & Keuangan', true),
  ('Akuntansi & Perpajakan', 'Bisnis & Keuangan', true),
  ('Digital Marketing & SEO', 'Bisnis & Keuangan', true),
  ('Market Research', 'Bisnis & Keuangan', true),
  ('Audit & Analisis Laporan Keuangan', 'Bisnis & Keuangan', true),

  -- Rekayasa & Hardware (5)
  ('Internet of Things (IoT) & Mikrokontroler', 'Rekayasa & Hardware', true),
  ('Desain CAD & 3D Modeling', 'Rekayasa & Hardware', true),
  ('Electrical & Circuit Design', 'Rekayasa & Hardware', true),
  ('Perencanaan Struktur & Konstruksi', 'Rekayasa & Hardware', true),
  ('Prototyping & Manufaktur', 'Rekayasa & Hardware', true),

  -- Komunikasi, Sosial & Hukum (5)
  ('Public Speaking & Presentasi', 'Komunikasi, Sosial & Hukum', true),
  ('Copywriting & Content Writing', 'Komunikasi, Sosial & Hukum', true),
  ('Social Media Management', 'Komunikasi, Sosial & Hukum', true),
  ('Legal Research & Drafting', 'Komunikasi, Sosial & Hukum', true),
  ('Analisis Kebijakan & Regulasi', 'Komunikasi, Sosial & Hukum', true),

  -- Pendidikan & Riset (4)
  ('Desain Media Pembelajaran', 'Pendidikan & Riset', true),
  ('Riset Ilmiah & Penulisan Karya Tulis', 'Pendidikan & Riset', true),
  ('Psikologi & Riset Perilaku Pengguna', 'Pendidikan & Riset', true),
  ('Pengembangan Kurikulum & Evaluasi', 'Pendidikan & Riset', true),

  -- Manajemen & Soft Skills (3)
  ('Project Management', 'Manajemen & Soft Skills', true),
  ('Leadership & Team Coordination', 'Manajemen & Soft Skills', true),
  ('Negosiasi & Komunikasi Interpersonal', 'Manajemen & Soft Skills', true)
ON CONFLICT DO NOTHING;

-- 3. Seed tepat 82 Pemetaan Rekomendasi Skill per Program Studi (40/40 skill terpetakan)
WITH mappings(sp_code, skill_name, priority) AS (
  VALUES
    -- Sistem Informasi (9)
    ('SI', 'System Analysis & Design', 1),
    ('SI', 'UI/UX Design', 1),
    ('SI', 'Database Management', 1),
    ('SI', 'Data Analysis', 1),
    ('SI', 'Project Management', 2),
    ('SI', 'Business Plan & Pitching', 2),
    ('SI', 'Microsoft Excel & Spreadsheet', 2),
    ('SI', 'Frontend Development', 2),
    ('SI', 'Prototyping & Wireframing', 2),

    -- Teknik Informatika (9)
    ('TI', 'Frontend Development', 1),
    ('TI', 'Backend Development', 1),
    ('TI', 'Mobile App Development', 1),
    ('TI', 'Database Management', 1),
    ('TI', 'Machine Learning & AI', 1),
    ('TI', 'Cybersecurity', 2),
    ('TI', 'Cloud Computing & DevOps', 2),
    ('TI', 'Software Testing & QA', 2),
    ('TI', 'UI/UX Design', 2),

    -- Manajemen (8)
    ('MNJ', 'Business Plan & Pitching', 1),
    ('MNJ', 'Digital Marketing & SEO', 1),
    ('MNJ', 'Market Research', 1),
    ('MNJ', 'Project Management', 1),
    ('MNJ', 'Leadership & Team Coordination', 1),
    ('MNJ', 'Microsoft Excel & Spreadsheet', 2),
    ('MNJ', 'Financial Modeling & Budgeting', 2),
    ('MNJ', 'Public Speaking & Presentasi', 2),

    -- Akuntansi (7)
    ('AKT', 'Akuntansi & Perpajakan', 1),
    ('AKT', 'Audit & Analisis Laporan Keuangan', 1),
    ('AKT', 'Financial Modeling & Budgeting', 1),
    ('AKT', 'Microsoft Excel & Spreadsheet', 1),
    ('AKT', 'Business Intelligence & Visualization', 2),
    ('AKT', 'Business Plan & Pitching', 2),
    ('AKT', 'Data Analysis', 2),

    -- Teknik Elektro (7)
    ('TE', 'Internet of Things (IoT) & Mikrokontroler', 1),
    ('TE', 'Electrical & Circuit Design', 1),
    ('TE', 'Prototyping & Manufaktur', 1),
    ('TE', 'Machine Learning & AI', 2),
    ('TE', 'Backend Development', 2),
    ('TE', 'Project Management', 2),
    ('TE', 'Riset Ilmiah & Penulisan Karya Tulis', 2),

    -- Teknik Mesin (6)
    ('TM', 'Desain CAD & 3D Modeling', 1),
    ('TM', 'Prototyping & Manufaktur', 1),
    ('TM', 'Internet of Things (IoT) & Mikrokontroler', 2),
    ('TM', 'Project Management', 2),
    ('TM', 'Microsoft Excel & Spreadsheet', 2),
    ('TM', 'Riset Ilmiah & Penulisan Karya Tulis', 2),

    -- Teknik Sipil (6)
    ('TS', 'Perencanaan Struktur & Konstruksi', 1),
    ('TS', 'Desain CAD & 3D Modeling', 1),
    ('TS', 'Project Management', 1),
    ('TS', 'Microsoft Excel & Spreadsheet', 2),
    ('TS', 'Financial Modeling & Budgeting', 2),
    ('TS', 'Riset Ilmiah & Penulisan Karya Tulis', 2),

    -- Pendidikan Guru Sekolah Dasar (7)
    ('PGSD', 'Desain Media Pembelajaran', 1),
    ('PGSD', 'Pengembangan Kurikulum & Evaluasi', 1),
    ('PGSD', 'Public Speaking & Presentasi', 1),
    ('PGSD', 'Desain Grafis & Ilustrasi', 2),
    ('PGSD', 'Video Editing & Motion Graphics', 2),
    ('PGSD', 'Riset Ilmiah & Penulisan Karya Tulis', 2),
    ('PGSD', 'Copywriting & Content Writing', 2),

    -- Psikologi (8)
    ('PSI', 'Psikologi & Riset Perilaku Pengguna', 1),
    ('PSI', 'Riset Ilmiah & Penulisan Karya Tulis', 1),
    ('PSI', 'Public Speaking & Presentasi', 1),
    ('PSI', 'Negosiasi & Komunikasi Interpersonal', 1),
    ('PSI', 'Market Research', 2),
    ('PSI', 'Data Analysis', 2),
    ('PSI', 'UI/UX Design', 2),
    ('PSI', 'Leadership & Team Coordination', 2),

    -- Ilmu Komunikasi (8)
    ('IKOM', 'Public Speaking & Presentasi', 1),
    ('IKOM', 'Copywriting & Content Writing', 1),
    ('IKOM', 'Social Media Management', 1),
    ('IKOM', 'Digital Marketing & SEO', 1),
    ('IKOM', 'Fotografi & Videografi', 2),
    ('IKOM', 'Video Editing & Motion Graphics', 2),
    ('IKOM', 'Desain Grafis & Ilustrasi', 2),
    ('IKOM', 'Market Research', 2),

    -- Ilmu Hukum (7)
    ('IHK', 'Legal Research & Drafting', 1),
    ('IHK', 'Analisis Kebijakan & Regulasi', 1),
    ('IHK', 'Public Speaking & Presentasi', 1),
    ('IHK', 'Negosiasi & Komunikasi Interpersonal', 1),
    ('IHK', 'Riset Ilmiah & Penulisan Karya Tulis', 2),
    ('IHK', 'Copywriting & Content Writing', 2),
    ('IHK', 'Leadership & Team Coordination', 2)
)
INSERT INTO public.study_program_skills (study_program_id, skill_id, priority)
SELECT sp.id, s.id, m.priority
FROM mappings m
JOIN public.study_programs sp ON sp.code = m.sp_code
JOIN public.skills s ON lower(btrim(s.name)) = lower(btrim(m.skill_name))
ON CONFLICT (study_program_id, skill_id) DO NOTHING;

-- 4. Backfill aman (berjalan SETELAH 11 program studi di Langkah 1 tersedia)
UPDATE public.profiles p
SET study_program_id = sp.id,
    study_program = sp.name
FROM public.study_programs sp
WHERE p.study_program_id IS NULL
  AND p.study_program IS NOT NULL
  AND lower(btrim(p.study_program)) = lower(btrim(sp.name));
