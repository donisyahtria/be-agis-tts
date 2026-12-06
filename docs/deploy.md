# Deploy repo backend ke Vercel + Neon

> Pembaruan 4 Desember 2026: tersedia validasi produksi dan bootstrap admin tiga peran. Panduan di bawah menyiapkan konfigurasi; belum menjadi bukti deployment cloud pada akun pemilik.

Repo ini hanya melayani API dan database. Frontend memiliki repository serta proyek Vercel sendiri. Lokal, pengujian, dan produksi memakai PostgreSQL dengan satu file prisma/schema.prisma. Neon dapat digunakan untuk database produksi.

## 1. Siapkan database

Buat PostgreSQL di Neon. Simpan dua connection string dari panel Connect:

- Direct: digunakan terminal saat menjalankan migrasi/seed.
- Pooled: digunakan aplikasi produksi; host biasanya mengandung `-pooler`.

Koneksi aplikasi dan migrasi dijelaskan pada [panduan Neon untuk Prisma](https://neon.com/docs/guides/prisma). Repo ini memakai Prisma 6 dan env DATABASE_URL pada schema; tidak perlu menyalin contoh konfigurasi Prisma versi lain dari dokumentasi terbaru.

Jalankan dari root repo backend, dengan server lokal dihentikan agar Prisma Client tidak sedang terkunci di Windows:

```powershell
npm.cmd ci
$env:DATABASE_URL="postgresql://USER:PASSWORD@DIRECT_HOST/DB?sslmode=require"
npm.cmd run db:deploy
npm.cmd run generate
$env:SEED_DEMO="false"
npm.cmd run db:seed
Remove-Item Env:DATABASE_URL
Remove-Item Env:SEED_DEMO
```

Ganti placeholder pada komputermu; jangan commit URL berisi password. Environment terminal menimpa nilai .env hanya selama nilainya masih dipasang. Langkah ini membuat tabel/data awal pada Neon; data PostgreSQL lokal tidak dipindah otomatis. Seed memakai upsert sehingga kelas/konten yang sudah ada tidak ditimpa.

## 2. Import repo backend di Vercel

Upload isi repo ini ke GitHub, lalu Add New → Project → repo backend:

| Pengaturan       | Nilai                                                         |
| ---------------- | ------------------------------------------------------------- |
| Root Directory   | `./`                                                          |
| Framework Preset | Other                                                         |
| Build Command    | `npm run build`                                               |
| Output Directory | `public`                                                      |
| Install Command  | Otomatis berdasarkan package-lock.json; dapat diisi `npm ci`. |

`vercel.json` memakai framework null agar deployment mengikuti adapter function `api/index.js` secara eksplisit. Build menghasilkan Prisma Client PostgreSQL. Route `/api/*` masuk ke adapter yang mengekspor `src/app.js`. File `src/index.js` hanya untuk server lokal. Folder public berisi robots.txt; akses root backend bukan halaman frontend. Pemeriksaan API ada pada `/api/health`.

Environment Production proyek backend:

| Nama                | Nilai                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| DATABASE_URL        | Connection string pooled Neon dengan SSL. Untuk Prisma 6, dapat ditambah `connection_limit=1`; pakai `&` jika URL sudah memiliki `?`. |
| APP_ORIGIN          | URL frontend final, misalnya `https://time-to-study-frontend.vercel.app`, tanpa slash terakhir.                                       |
| SEED_DEMO           | `false`                                                                                                                               |

Build tidak menjalankan migrasi/seed otomatis. DATABASE_URL selalu berisi koneksi PostgreSQL. Vercel mengatur environment produksi sehingga cookie Secure aktif. Rahasia tidak masuk ke repo frontend atau variabel VITE_*.

## 3. Hubungkan frontend

Setelah backend berhasil dideploy:

1. Cek `https://DOMAIN_BACKEND/api/health` menghasilkan JSON ok.
2. Cek `/api/state` menampilkan state publik dan kelas; jika 503/500, periksa database/migrasi/seed.
3. Pada proyek Vercel frontend, isi BACKEND_URL dengan `https://DOMAIN_BACKEND`, tanpa `/api` atau slash terakhir.
4. Setelah URL frontend final diketahui, samakan APP_ORIGIN backend lalu redeploy backend.
5. Akses login dan fitur melalui URL frontend; proxy frontend meneruskan request dan cookie ke backend.

Backend harus dapat dijangkau proxy tanpa layar login Deployment Protection Vercel; autentikasi fitur aplikasi tetap diurus middleware Express. Gunakan endpoint produksi stabil. Domain preview frontend lain akan ditolak request tulisnya jika tidak sama dengan APP_ORIGIN.

Proxy menjaga browser tetap same-origin pada domain frontend, meskipun FE/BE disimpan pada repo dan proyek hosting berbeda. Cookie tidak memiliki Domain sehingga cocok dipakai lewat proxy. Jangan mengganti pengecekan Origin atau melonggarkan cookie hanya untuk mengatasi salah alamat frontend.

## 4. Uji alur nyata

Admin membuat akun guru melalui menu Pengguna → siswa mendaftar sendiri pada sekolah aktif dan kelas terbuka → guru masuk → siswa menyimpan tugas lalu reload → siswa mengirim pesan → guru mengambil data dan membalas → siswa mengambil data lagi. Pendaftaran publik guru/admin ditolak, termasuk jika request membawa kode undangan lama.

Deployment cloud belum diverifikasi sampai diuji pada akun hosting/database tujuan. Kode dan konfigurasi lokal tidak dapat memastikan koneksi/kuota/environment milik akunmu. [Vercel Node functions](https://vercel.com/docs/functions/runtimes/node-js) dan [perubahan environment](https://vercel.com/docs/environment-variables/managing-environment-variables) menjadi rujukan pengaturan platform.

## Kembali ke pengembangan lokal

Hapus override DATABASE_URL terminal jika masih ada, sehingga koneksi kembali ke PostgreSQL lokal pada .env. Tidak perlu mengganti provider atau schema. Jika database lokal belum tersedia, buat melalui pgAdmin/SQL terlebih dahulu, lalu `npm run db:setup`. Untuk perubahan model baru gunakan `npm run db:migrate -- --name nama_perubahan` pada development. Hentikan API saat menjalankan generate di Windows agar file Client tidak terkunci.

## Persiapan produksi yang memisahkan koneksi lokal

Salin `.env.production.example` menjadi `.env.production`, lalu isi koneksi pooled/direct dari **database tujuan yang sama**, origin HTTPS frontend final dan akun admin produksi pilihanmu. File `.env.production` diabaikan Git; `.env` lokal tetap digunakan server lokal. Jangan menyalin password admin lokal sebagai password produksi.

```powershell
Copy-Item .env.production.example .env.production
# Isi file tersebut melalui editor, lalu:
npm.cmd run production:check
# Setelah target database sudah ditinjau dan konfigurasi benar:
npm.cmd run production:prepare -- --apply
```

Default script hanya memvalidasi isian, tanpa koneksi/mutasi database. `--apply` menjalankan migrasi, seed dan bootstrap admin dengan koneksi **direct** serta `SEED_DEMO=false`; password/koneksi tidak dicetak. Guard menolak target lokal, placeholder, origin salah, SSL tidak disetel dan direct URL pooler. Guard ini memeriksa konfigurasi, bukan membuktikan koneksi atau kuota cloud. Admin yang sudah ada tidak direset password-nya oleh bootstrap.

Jalankan `npm.cmd ci`/`npm.cmd run generate` dahulu agar Client sesuai schema. Pada Windows hentikan server yang memakai Client ketika perlu generate. Script tidak memindahkan data lokal ke cloud dan tidak menghapus database produksi. Migrasi/seed bukan bagian dari setiap request server.

Di Vercel runtime cukup isi DATABASE_URL pooled, APP_ORIGIN, SEED_DEMO=false. Akun guru dibuat oleh admin, tanpa variabel kode undangan. DIRECT_DATABASE_URL dan password bootstrap admin dipakai terminal persiapan, tidak perlu dipublikasikan ke frontend atau dibundel sebagai variabel VITE_*.

Setelah backend/frontend dideploy, jalankan pemeriksa URL pada repo frontend dan uji tiga peran lewat HTTPS: admin membuat sekolah/guru, guru membuat kelas, siswa masuk/menyimpan data, pesan/balasan, janji, laporan, logout dan penolakan akses. Health 200 saja tidak membuktikan database maupun cookie bekerja.

Rujukan konfigurasi: [Vercel Express](https://vercel.com/docs/frameworks/backend/express), [environment pada route](https://vercel.com/docs/project-configuration/vercel-json#using-environment-variables-in-routes), dan [koneksi Prisma–Neon](https://neon.com/docs/guides/prisma). Contoh Neon terkini membahas Prisma 7; repo ini tetap Prisma 6, sehingga memakai override DATABASE_URL pada proses migrasi, bukan menyalin konfigurasi versi lain.
