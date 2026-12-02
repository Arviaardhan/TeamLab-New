# Standar Pengelolaan Database — TeamLab

Dokumen ini menetapkan standar resmi pengelolaan database PostgreSQL pada project **TeamLab** menggunakan **Supabase MCP**.

## Tujuan Utama

- Mengurangi *human error* saat mengelola schema dan data.
- Mencegah duplikasi tabel, kolom, trigger, maupun policy.
- Menjaga konsistensi struktur database lintas fitur dan anggota tim.
- Memastikan setiap perubahan schema dapat dilacak (*traceable*) dan terverifikasi.
- Menjaga keamanan **Row Level Security (RLS)**, hak akses (`GRANT`), dan privasi data mahasiswa.

---

## Struktur Folder `database/`

```text
database/
├── README.md                 # Panduan & standar pengelolaan database (dokumen ini)
├── DATABASE_SCHEMA.md        # Dokumentasi kondisi schema aktual yang terverifikasi di Supabase
├── DATABASE_CHANGELOG.md     # Riwayat perubahan & migration yang sudah diterapkan
├── migrations/               # Arsip file SQL migration yang benar-benar diterapkan ke Supabase
└── seeds/                    # File SQL seed data awal (misalnya master data skills)
```

---

## Informasi Project Supabase

| Atribut | Nilai |
| :--- | :--- |
| **Nama Project** | `TeamLab Database` |
| **Project ID / Ref** | `xrogtvehdifxfuecisci` |
| **Region** | `ap-south-1` |
| **Database Engine** | PostgreSQL `17` (`17.12.0.000`) |
| **Akses Manajemen** | Supabase MCP (`supabase_mcp`) |

---

## Standar Pengelolaan Perubahan Database

### A. Sebelum Membuat Perubahan

Setiap perubahan database **wajib** melalui tahap pemeriksaan terlebih dahulu (READ-ONLY) via Supabase MCP:

1. **Periksa keberadaan objek:** Cek apakah tabel, kolom, index, function, trigger, atau policy yang direncanakan sudah tersedia agar tidak terjadi duplikasi.
2. **Periksa relasi & constraint:** Cek Primary Key, Foreign Key (termasuk aturan `ON DELETE` / `ON UPDATE`), `UNIQUE`, `NOT NULL`, dan `CHECK`.
3. **Periksa dampak ke fitur berjalan:** Pastikan perubahan tidak merusak halaman atau alur fitur yang sudah ada (Auth, Profile, Talent, Dashboard, dsb.).
4. **Periksa RLS & `GRANT` terkait:** Pastikan model akses (`authenticated` vs `anon`) jelas serta tidak membuka celah akses tidak sah.
5. **Buat rancangan SQL terlebih dahulu:** Tampilkan dan tinjau rancangan SQL sebelum diterapkan ke Supabase.

### B. Saat Melakukan Perubahan

1. **Gunakan migration unik:** Setiap perubahan DDL harus diterapkan melalui migration dengan format nama `YYYYMMDDHHMMSS_nama_perubahan_snake_case.sql` yang unik.
2. **Hindari perubahan destruktif:** Hindari `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, atau pengubahan tipe data yang berisiko menghilangkan data.
3. **Gunakan pengecekan kondisi bila sesuai:** Gunakan `IF NOT EXISTS` (atau pengecekan kondisi eksplisit) untuk objek baru yang bersifat idempoten bila relevan.
4. **Persetujuan eksplisit untuk aksi hapus:** **Dilarang keras** menghapus tabel, kolom, atau data pengguna tanpa persetujuan langsung dari pemilik project.
5. **Jangan menonaktifkan RLS:** Row Level Security (**RLS**) wajib tetap aktif (`true`) pada seluruh tabel di schema `public`.
6. **Keamanan kredensial frontend:** **Dilarang keras** menaruh `service_role` key atau secret key pada kode frontend (HTML/CSS/JS). Frontend hanya boleh memakai `SUPABASE_URL` dan *publishable/anon key*.
7. **Ikuti praktik keamanan Supabase/Postgres:**
   - Gunakan klausa `TO authenticated` / `TO anon` pada RLS policy (jangan gunakan `auth.role()` yang sudah *deprecated*).
   - Bungkus `auth.uid()` dengan `(SELECT auth.uid())` di dalam RLS policy demi performa.
   - Policy `UPDATE` wajib menyertakan `USING` dan `WITH CHECK`.
   - Cabut privilege non-CRUD bawaan (`REVOKE REFERENCES, TRIGGER, TRUNCATE`) dari `anon` dan `authenticated` pada tabel `public` agar tidak ada celah bypass RLS maupun pembuatan trigger/FK dari client.
   - Fungsi trigger `SECURITY DEFINER` wajib mengunci `SET search_path = ''` dan mencabut izin `EXECUTE` dari `PUBLIC`, `anon`, dan `authenticated`.
   - RPC `SECURITY DEFINER` yang dipanggil oleh frontend (seperti `create_team_with_leader()` dan `get_team_position_capacities()`) wajib mengunci `SET search_path = ''`, memvalidasi `auth.uid() IS NOT NULL` di dalam fungsi, tidak menerima `created_by`/`profile_id` dari client, mencabut `EXECUTE` dari `PUBLIC` & `anon`, serta hanya memberikan `GRANT EXECUTE` ke `authenticated`.
   - Setiap perubahan signature fungsi PostgreSQL (penambahan/perubahan parameter) wajib memperhatikan potensi *function overload* di PostgREST: jika fungsi belum pernah diterapkan di Supabase, perbarui draft lokal sebelum diterapkan agar tidak memerlukan `DROP FUNCTION`; jika sudah aktif di Supabase, pastikan tidak meninggalkan overload lama yang ambigu serta perbarui `REVOKE`/`GRANT EXECUTE` untuk signature baru.
   - Seluruh tautan URL opsional yang disimpan dari input pengguna (`registration_link`, `whatsapp_link`, `resource_link`) wajib dinormalisasi (`NULLIF(btrim(...), '')`) dan divalidasi hanya memakai skema `http://` atau `https://`.
   - Data privat milik tim (seperti `whatsapp_link` yang hanya boleh dilihat anggota resmi yang disetujui) **wajib dipisahkan ke tabel privat tersendiri (`public.team_private_contacts`, relasi 1:1, RLS *fail-closed*)** daripada mengandalkan *column-level `GRANT SELECT`* atau penyembunyian di UI, sehingga `public.teams` tetap kompatibel penuh dengan Supabase Data API (`select('*')` & *nested joins*) tanpa risiko kebocoran data privat.
   - Jangan membuka `SELECT` langsung pada tabel keanggotaan sensitif (`public.team_members`) untuk fitur pencarian publik/terautentikasi; gunakan RPC agregasi yang tidak mengembalikan `profile_id` atau PII.

### C. Setelah Melakukan Perubahan

1. **Verifikasi struktur tabel:** Cek kolom, tipe data, constraint, dan index secara langsung dari Postgres (`information_schema` / `pg_catalog`).
2. **Verifikasi data yang berubah:** Jika ada *seed* atau perubahan data, pastikan jumlah baris dan isinya sesuai harapan.
3. **Verifikasi trigger, relasi, `GRANT`, dan RLS:** Pastikan trigger aktif, `GRANT` minimal tepat, RLS aktif, dan seluruh policy bekerja sesuai skenario.
4. **Jalankan Security & Performance Advisor:** Cek melalui `get_advisors` untuk memastikan tidak ada celah keamanan atau regresi performa baru.
5. **Catat perubahan:**
   - Simpan file SQL persis seperti yang diterapkan ke `database/migrations/` (atau `database/seeds/` untuk seed data).
   - Perbarui [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) agar selalu sinkron dengan kondisi aktual Supabase.
   - Tambahkan entri riwayat perubahan di [DATABASE_CHANGELOG.md](./DATABASE_CHANGELOG.md).

---

## Standar Pengerjaan & Konvensi File

1. **Sumber Kebenaran (*Source of Truth*):** Seluruh pemeriksaan dan penerapan perubahan dilakukan melalui **Supabase MCP** dan diverifikasi langsung ke database.
2. **Penamaan File Migration (`database/migrations/`):**
   - Format: `<version>_<migration_name>.sql`
   - Contoh: `20261201152433_add_auth_profile_trigger.sql`
   - Isi file **harus identik** dengan SQL yang benar-benar diterapkan di `supabase_migrations.schema_migrations`.
3. **Penamaan File Seed (`database/seeds/`):**
   - Format: `NN_<deskripsi_seed>.sql` (contoh: `01_seed_skills.sql`).
   - Seed SQL sebaiknya idempoten (misalnya menggunakan `ON CONFLICT DO NOTHING`) agar aman jika perlu dijalankan ulang.
4. **Pencegahan Eksekusi Ganda:** Sebelum menjalankan migration apa pun, selalu periksa `list_migrations` melalui Supabase MCP agar migration yang sama tidak pernah dijalankan dua kali secara tidak sengaja.

---

## Prosedur Step-by-Step: Membuat, Menerapkan, & Memverifikasi Migration (via Supabase MCP)

Ikuti urutan langkah berikut setiap kali akan mengubah schema database:

### 1. Membuat Rancangan Migration
1. Jalankan pemeriksaan **READ-ONLY** via Supabase MCP:
   - `list_tables` (`verbose: true`) untuk mengecek tabel, kolom, PK, dan FK yang sudah ada.
   - `execute_sql` (`SELECT` saja) untuk mengecek `pg_constraint`, `pg_indexes`, `pg_trigger`, `pg_policies`, dan `role_table_grants`.
   - `list_migrations` untuk memastikan migration serupa belum pernah diterapkan.
2. Susun rancangan SQL yang:
   - Menggunakan nama migration deskriptif berformat `snake_case` (contoh: `create_teams_and_roles_tables`).
   - Non-destruktif (hindari `DROP` / `TRUNCATE` tanpa persetujuan eksplisit).
   - Menjaga RLS tetap aktif (`ENABLE ROW LEVEL SECURITY`) serta menyertakan `GRANT` minimal dan RLS Policies yang sesuai.
3. Tampilkan dan tinjau rancangan SQL bersama pemilik project sebelum dijalankan.

### 2. Menerapkan Migration
1. Jalankan DDL melalui tool Supabase MCP **`apply_migration`** dengan parameter `project_id`, `name` (`snake_case`), dan `query` yang sudah disetujui.
   - Untuk perubahan yang besar/berisiko, terapkan secara bertahap (satu tanggung jawab per migration).
   - Untuk *seed data* (DML `INSERT ... ON CONFLICT DO NOTHING`), simpan filenya di `database/seeds/` terlebih dahulu lalu jalankan secara terkontrol melalui `execute_sql` setelah disetujui.
2. Segera jalankan `list_migrations` untuk memperoleh nomor `version` (timestamp UTC) yang tercatat di `supabase_migrations.schema_migrations`.
3. Simpan salinan SQL yang **identik** dengan yang diterapkan ke `database/migrations/<version>_<name>.sql`.

### 3. Memverifikasi & Mendokumentasikan
1. Jalankan query **READ-ONLY** via `execute_sql` untuk memverifikasi:
   - Tabel, kolom, tipe data, constraint, dan index baru sesuai rancangan.
   - Trigger & function aktif dengan mode keamanan dan `search_path` yang benar.
   - `GRANT` dan RLS Policies aktif sesuai target role (`authenticated` / `anon`).
   - Jumlah dan isi baris (khusus jika menjalankan seed data).
2. Jalankan **`get_advisors`** untuk tipe `security` dan `performance` guna memastikan tidak muncul peringatan keamanan atau performa baru.
3. Perbarui dokumentasi di folder `database/`:
   - Sinkronkan [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) dengan struktur aktual terbaru.
   - Tambahkan entri baru (beserta hasil verifikasinya) di [DATABASE_CHANGELOG.md](./DATABASE_CHANGELOG.md).
