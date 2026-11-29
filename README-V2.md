# MATH RACING V2

Versi pengembangan berada di branch `math-racing-v2`. Branch `main` dan data event lama tidak diubah.

## Konfigurasi aplikasi
- Framework: React + Vite.
- Backend: Supabase.
- Build membutuhkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
- Jangan pernah memasukkan `service_role` ke frontend atau GitHub Pages.
- Build GitHub Actions hanya memeriksa kompilasi; bukan bukti integrasi Supabase berjalan.

## Urutan SQL dan prasyarat
Sebelum migrasi apa pun, buat backup database Supabase dan pastikan project ref benar.
File SQL di repository merupakan skrip bertahap, bukan otomatis dijalankan oleh GitHub:
1. `supabase/schema.sql` hanya untuk instalasi database baru yang belum memiliki schema.
2. `supabase/anti_cheat.sql` untuk versi dasar anti-cheat.
3. `supabase/locked_exam.sql` untuk timer server dan pemulihan peserta.
4. `supabase/v2_additive_migration.sql` menambahkan struktur data V2.
5. `supabase/v2_safety_controls.sql` menambahkan RPC jeda/lanjut server dan pengaman insert jawaban ketika event dijeda.

**Penting:** Jangan menjalankan `schema.sql` pada database produksi yang sudah berisi tabel. Skrip langkah 2–5 perlu ditinjau terhadap kondisi aktual database terlebih dahulu. Jalankan satu per satu di Supabase SQL Editor, periksa hasil setiap langkah, dan hentikan bila muncul error. Jangan menjalankan seluruh file sekaligus tanpa backup.

## Yang sudah tersedia pada frontend
- Login guru dan dashboard event.
- Buat event, kode balapan, konfigurasi durasi dan kuota kategori.
- Bank soal pilihan ganda: tambah, edit, hapus, dan atur urutan.
- Monitoring peserta, ranking, catatan anti-cheat, hasil jawaban.
- Ekspor Excel dan cetak laporan melalui browser.
- Arena 3D dengan model motor, bentuk pembalap sederhana, dan label peserta.
- Join siswa dengan kode event menggunakan RPC sesi lama.
- Tombol jeda/lanjut guru kini terhubung ke RPC server yang ditambahkan pada `v2_safety_controls.sql`.

## Status yang belum boleh dianggap siap produksi
- Migrasi SQL V2 belum diterapkan atau diuji pada project Supabase aktual.
- Akun siswa permanen, registrasi mandiri, dan pemulihan akun belum dihubungkan ke UI.
- Impor Excel dan manajemen akun siswa belum selesai.
- Empat tipe soal (pilihan tunggal, pilihan kompleks, benar/salah, jawaban singkat) belum terintegrasi penuh ke alur soal dan RPC.
- Timer siswa masih memakai tampilan countdown lokal; auto-submit timeout dan sinkronisasi penuh harus diuji/dibangun melalui RPC server.
- Riwayat lintas event, pembahasan lengkap, dan sertifikat belum selesai.
- Laporan PDF masih menggunakan dialog cetak browser.
- Model pembalap saat ini merupakan bentuk 3D sederhana, bukan aset pembalap realistis sesuai referensi visual.
- Kamera arena dan pergerakan motor belum sepenuhnya terikat pada waktu/progres server.
- RLS, hak akses, anti-cheat, dan seluruh alur harus diuji end-to-end pada project staging sebelum produksi.

## Status keamanan dan data
- Branch `main` tidak diubah.
- Jangan menghapus atau mengganti tabel legacy `racing_events`, `race_players`, `race_questions`, atau `race_answers`.
- Migrasi V2 bersifat tambahan, tetapi tetap perlu backup dan audit terhadap schema aktual.
- Browser anti-cheat hanya mencatat sinyal yang tersedia; tidak dapat menjamin pencegahan penggunaan perangkat lain atau bantuan eksternal.

## Pengujian berikutnya
1. Jalankan build GitHub Actions pada branch ini.
2. Audit dan terapkan migrasi ke project staging, bukan produksi terlebih dahulu.
3. Uji login guru, buat event, join dua siswa, jawab soal, timer, jeda/lanjut, anti-cheat, ranking, ekspor, dan akses lintas akun.
4. Setelah semua lolos dan pemilik menyetujui, rencanakan deploy ke branch utama.
