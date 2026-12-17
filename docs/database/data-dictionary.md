# Data Dictionary — Istilah Database TeamLab

| Istilah | Representasi Database | Penjelasan |
|---|---|---|
| **Team Leader** | `teams.created_by` & `team_members (is_leader = true, member_status = 'active')` | Mahasiswa pembuat tim yang memiliki hak penuh mengelola informasi tim, posisi, seleksi kandidat, finalisasi, pencatatan prestasi, dan penghapusan tim. |
| **Candidate Pool** | `team_members.member_status = 'waiting_assignment'` (`position_id IS NULL`) | Kumpulan kandidat yang lolos seleksi awal (*Shortlist*) atau menerima undangan (*Invitation*), belum memiliki role draft dan belum menjadi anggota resmi. |
| **Draft Team Composition** | `team_members.member_status = 'provisional'` (`position_id IS NOT NULL`, `finalized_at IS NULL`) | Susunan sementara penempatan kandidat pada role tertentu yang tersimpan persisten di database dan masih dapat diubah sebelum finalisasi. |
| **Active Member (Anggota Resmi)** | `team_members.member_status = 'active'` (`finalized_at IS NOT NULL` untuk non-leader) | Mahasiswa yang telah resmi bergabung ke tim setelah proses Finalize Recruitment; berhak melihat kontak WhatsApp tim, tim `closed`/`completed`, dan menerima pencapaian kompetisi. |
| **Provisional Member** | `team_members.member_status = 'provisional'` | Kandidat yang dipilih masuk ke Draft Team Composition (`applications.status = 'selected'`), namun belum resmi menjadi anggota tim. |
| **Waiting Assignment** | `team_members.member_status = 'waiting_assignment'` | Status kandidat di dalam Candidate Pool yang belum ditempatkan ke role draft mana pun. |
| **Removed** | `team_members.member_status = 'removed'` | Status anggota yang dikeluarkan (`finalized_at IS NOT NULL`) atau kandidat Candidate Pool yang tidak terpilih saat finalisasi / menarik lamaran (`finalized_at IS NULL`). |
| **Recruitment Finalized** | `teams.recruitment_finalized_at IS NOT NULL` & `teams.status = 'closed'` | Kondisi setelah Ketua Tim menjalankan `finalize_team_recruitment()`: kandidat `provisional` menjadi `active`, sisa kandidat otomatis `rejected`, undangan pending dibatalkan, dan rekrutmen ditutup permanen. |
| **Completed Final State** | `teams.status = 'completed'` | Status permanen setelah kompetisi selesai. Seluruh pengeditan tim, anggota, dan posisi dikunci oleh trigger database, kecuali pencatatan/pembaruan `team_achievements` dan `delete_team()`. |
| **Same Institution Only** | `teams.same_institution_only = true` | Aturan pembatasan yang membuat tim hanya dapat dilihat, dilamar, atau mengundang mahasiswa dari universitas yang sama dengan Ketua Tim (divalidasi di RLS & RPC). |
| **Competition Achievement** | `public.team_achievements` (`UNIQUE (team_id)`) | Catatan hasil kompetisi (1 baris per tim) yang dicatat Ketua Tim setelah `completed` dengan bukti tautan dan tanggal setelah deadline lomba. Hanya `achievement_type = 'juara_1'` yang menambah statistik **Wins**. |
