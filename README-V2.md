# MATH RACING V2

Pengerjaan versi baru pada branch `math-racing-v2`; branch main tetap tidak disentuh.

Konfigurasi build memerlukan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Jangan pernah memasukkan service_role ke frontend.

Tinjau dan backup database sebelum menjalankan `supabase/v2_additive_migration.sql`.

Catatan: UI dashboard, login guru, event, monitoring peserta, tambah/hapus soal pilihan ganda dan join peserta memakai RPC legacy sudah disiapkan. Akun siswa permanen, impor massal, semua tipe soal, riwayat, sertifikat, pause/resume, ekspor, dan integrasi backend aman belum selesai. Jangan anggap fungsi itu aktif sebelum diuji dan dimigrasikan.