# Penyerahan dan dokumentasi asal karya

Identitas: **Time to Study**, v1.0.0, dokumentasi atribusi 7 Desember 2026, kode internal TTS-AGIS-2026-01. Pengembangan web: **Doni Syahtria**. Konsep, proposal dan HTML awal: **Asyura Nur Agisha**.

## Sebelum dikirim

1. Periksa nama, kontribusi nyata dan aturan kampus bersama penyusun. Konfirmasi lingkup izin tertulis; jangan menganggap pembimbing telah menyetujuinya.
2. Uji versi yang diserahkan. Pisahkan hasil teknis dari hasil penilaian ahli/manusia dan penelitian; jangan mengisi hasil yang belum dilakukan.
3. Simpan perubahan Git yang sudah ditinjau. Tag dapat dibuat setelah commit final, misalnya `git tag -a tugas-v1.0.0 -m "Versi penyerahan Time to Study"`. Tag menunjuk commit; jangan menandai HEAD lama sementara perubahan penyerahan belum di-commit. Tag lokal tidak otomatis ada di remote.
4. Dari masing-masing repo jalankan `npm.cmd run handover:archive`. Memerlukan Python 3 dan Git. Script membuat ZIP source, manifest hash SHA-256, riwayat maksimal 100 commit, ID commit dasar dan penanda perubahan lokal. File baru yang tidak diabaikan Git turut disertakan; hasil adalah snapshot kerja, bukan klaim bahwa seluruhnya sudah di-commit.
5. Arsip berada di `releases/`, diabaikan Git dan tidak ditempatkan pada direktori publik website. File `.env*` (termasuk template), credential, `.git`, dependency, build, hasil tes, database lokal dan data penelitian operasional dikecualikan. Konfigurasi contoh tetap tersedia di repo asli dan panduan deploy menjelaskan variabel yang diperlukan. Script memeriksa pola credential serta nilai rahasia lokal yang dikenal, tetapi tinjau isi ZIP sebelum membagikannya.
6. Simpan proposal asli, PDF identitas, source FE/BE, manifest, checksum, rekaman demo dan screenshot bertanggal. Catat asal rekaman: demo otomatis dengan data sintetis tidak sama dengan uji manusia. Simpan salinan di lokasi yang dikendalikan pemilik; backup `.git` dan database jika perlu dilakukan terpisah dengan pengamanan yang sesuai.
7. Kirim pesan sesuai [template penyerahan](pesan-penyerahan.txt). Lengkapi nama penerima, tanggal nyata dan nama/hash berkas. Simpan pesan serta balasan/tanda terima. Tidak ada pesan yang dikirim otomatis oleh proyek ini.

## Akses demonstrasi

- Gunakan akun siswa/guru sintetis sesuai skenario; sediakan akses admin hanya bila dibutuhkan untuk penilaian.
- Akun pemilik GitHub, Vercel, Railway dan Neon tetap dikelola pemilik. Jangan menyerahkan token, password database, akun pemilik, cookie atau salinan data siswa untuk keperluan demo.
- Jika source tidak diwajibkan untuk penilaian, repo dapat tetap privat. Jika source diwajibkan, berikan versi yang telah ditinjau bersama ketentuan penggunaan dan atribusi; keputusan mengikuti aturan tugas yang berlaku.
- Perubahan visibilitas repo, transfer akun, pengiriman berkas dan pemberian akses tidak dilakukan otomatis oleh script arsip.

## Pemeriksaan arsip

Manifest menyimpan SHA-256 setiap file. File `.zip.sha256` memuat hash ZIP. Pada PowerShell gunakan `Get-FileHash -Algorithm SHA256 PATH_ARSIP.zip` lalu cocokkan nilai dengan checksum. Hash membantu memeriksa integritas salinan, bukan bukti tunggal kepemilikan atau stempel waktu independen. Riwayat Git dapat diubah; simpan pula bukti eksternal seperti pesan penyerahan dan catatan deployment yang nyata.

Frontend menyimpan identitas publik pada `/tentang-karya`, `/ketentuan-penggunaan`, `/karya.json` dan `/dokumen/identitas-karya.pdf`. Source kebenaran untuk footer/PDF frontend adalah `src/content/work-identity.js`. Jalankan `npm.cmd run docs:build` dan build ulang frontend setelah identitas diperbarui. Dokumen proposal sumber tidak dimodifikasi.

Lihat [ketentuan penggunaan](../../LICENSE.md), [kontribusi](../../AUTHORS.md), serta [persiapan pencatatan hak cipta](panduan-pencatatan-hak-cipta.md).

## Demo dan hasil pemeriksaan

Dari repo frontend, `npm.cmd run handover:demo` membuat rekaman halaman publik menggunakan API fixture sintetis pada `releases/demo/`. Tidak memerlukan ffmpeg dan tidak menggunakan akun/data produksi. Gunakan rekaman ini sebagai dokumentasi tampilan, bukan bukti penilaian manusia. Lihat [hasil verifikasi](hasil-verifikasi.md) untuk lingkup tes yang benar-benar dijalankan.
