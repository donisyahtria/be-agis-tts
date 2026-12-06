# Verifikasi atribusi dan arsip — 7 Desember 2026

Pengembangan web: Doni Syahtria. Konsep, proposal dan HTML awal: Asyura Nur Agisha.

- Frontend: delapan tes unit lulus; build Vite dan `check:release` lulus. Route informasi karya, metadata publik serta PDF identitas turut diperiksa dalam pemeriksaan rilis.
- Enam skenario browser terpilih lulus: atribusi/kontribusi/ketentuan/ID-EN/riwayat/ponsel, refresh informasi karya dalam sesi siswa/guru/admin, navbar login dan jalur admin langsung. Empat skenario informasi karya diulang setelah pengaturan screenshot animasi diperbaiki dan kembali lulus. Ini memakai API fixture sintetis, bukan deployment produksi atau pengujian ulang seluruh aplikasi.
- Dua tes exporter pada repo sintetis lulus: file `.env` yang sengaja di-track tetap dikecualikan, file untracked yang aman masuk, semua hash cocok, credential dikenal pada source membatalkan ekspor tanpa mencetaknya.
- Sebanyak 25 PDF keluaran proyek diperiksa teks setiap halamannya: kedua kontributor tertera. Form penelitian tetap satu halaman; PDF identitas dua halaman. Tampilan contoh PDF serta halaman desktop/ponsel diperiksa melalui screenshot.
- Rekaman `demo-atribusi.webm` dibuat otomatis dari halaman publik dengan API fixture. Playback Edge diverifikasi pada ukuran 1280×800. Rekaman tidak memakai data/akun produksi dan bukan bukti uji manusia atau persetujuan penerima.
- Proposal sumber tidak diubah. SHA-256: `dae543b321e673eb9a3f7100bb450edb16c0ca37a8e3b297fc40f27377ef607b`.
- Hasil manual/ahli/penelitian tidak diisi; 38 skenario manual masih berstatus belum dijalankan. Tidak ada akun hosting yang ditransfer, pesan yang dikirim atau permohonan DJKI yang diajukan.

Percobaan pertama tes browser dengan perekaman Playwright terhenti karena encoder ffmpeg tidak tersedia dan unduhannya diblokir lingkungan. Perekaman dipisahkan menjadi script `handover:demo` menggunakan encoder browser terpasang; tes perilaku biasa tidak memerlukan ffmpeg. Setelah itu seluruh skenario yang dipilih lulus. Runner Windows tertahan pada penutupan Vite setelah hasil keluar; server Vite milik tes dihentikan agar laporan selesai.

## Membuat ulang

Di frontend:

```powershell
npm.cmd test
python -m unittest discover -s tests -p test_archive_handover.py
npm.cmd run docs:build
npm.cmd run test:frontend -- --grep "kredit, kontribusi|halaman identitas|navbar publik|URL admin"
npm.cmd run handover:demo
npm.cmd run build
npm.cmd run check:release
npm.cmd run handover:archive
```

`handover:demo` memerlukan Microsoft Edge, port lokal 5176 yang kosong dan dependency frontend; `DEMO_PORT` dapat digunakan bila port perlu diganti. Script memakai Vite sementara, tidak mengubah backend/database. Di backend jalankan `npm.cmd run handover:archive` untuk snapshot repo backend. Perubahan atau hasil tes berikutnya memerlukan arsip baru; arsip lama tidak berubah otomatis setelah commit/push.
