# MATH RACING V2

Pengerjaan versi baru pada branch `math-racing-v2`; branch main tetap tidak disentuh.

Konfigurasi build memerlukan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Jangan pernah memasukkan service_role ke frontend.

Tinjau dan backup database sebelum menjalankan `supabase/v2_additive_migration.sql`.

Catatan progres terbaru: dashboard guru, login guru, event, monitoring peserta, ekspor Excel dasar, tambah/edit/hapus soal pilihan ganda, join peserta via RPC legacy, arena 3D, identitas/progres siswa, polling sesi siswa, pelaporan anti-cheat browser, dan timeline pelanggaran guru sudah ada pada frontend. Build GitHub Actions terakhir untuk polling dan pelaporan anti-cheat berhasil; build panel monitoring masih berjalan saat catatan ini ditulis.\n\nBelum selesai / belum terverifikasi: akun siswa permanen dan reset massal, impor peserta Excel, empat tipe soal dengan validasi server, timer otoritatif dan auto-submit, pause/resume server, riwayat dan pembahasan, sertifikat, laporan PDF, model pembalap realistis, kamera/animasi race yang sinkron server, audit keamanan RLS, serta pengujian integrasi end-to-end. Jangan jalankan migrasi SQL sebelum backup, review, dan persetujuan eksplisit. Jangan anggap aplikasi siap produksi.