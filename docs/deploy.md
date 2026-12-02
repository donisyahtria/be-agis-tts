# Deploy repo backend ke Vercel + Neon

Repo ini hanya melayani API dan database. Frontend memiliki repository serta proyek Vercel sendiri. SQLite lokal digunakan saat pengembangan; function produksi memakai PostgreSQL Neon.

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
npm.cmd run generate:postgresql
$env:SEED_DEMO="false"
npm.cmd run db:seed
Remove-Item Env:DATABASE_URL
Remove-Item Env:SEED_DEMO
# Kembalikan Client agar cocok dengan SQLite lokal sebelum dev/tes:
npm.cmd run generate
```

Ganti placeholder pada komputermu; jangan commit URL berisi password. Environment terminal menimpa nilai .env hanya selama nilainya masih dipasang. Langkah ini membuat tabel/data awal pada Neon, bukan memindahkan akun atau data dari dev.db. Seed memakai upsert sehingga kelas/konten yang sudah ada tidak ditimpa.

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
| TEACHER_INVITE_CODE | Kode undangan guru pilihan pengelola. Kosong menutup pendaftaran guru.                                                                |
| SEED_DEMO           | `false`                                                                                                                               |

Build tidak menjalankan migrasi/seed otomatis. Jangan isi DATABASE_URL dengan `file:./dev.db` di produksi. Vercel mengatur environment produksi sehingga cookie Secure aktif. Rahasia tidak masuk ke repo frontend atau variabel VITE_*.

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

Daftar siswa dan guru dari frontend → simpan tugas lalu reload → siswa mengirim pesan → guru mengambil data dan membalas → siswa mengambil data lagi. Sesudah guru yang diperlukan mendaftar, TEACHER_INVITE_CODE bisa dikosongkan lalu backend diredeploy untuk menutup pendaftaran guru.

Deployment cloud belum diverifikasi sampai diuji pada akun hosting/database tujuan. Kode dan konfigurasi lokal tidak dapat memastikan koneksi/kuota/environment milik akunmu. [Vercel Node functions](https://vercel.com/docs/functions/runtimes/node-js) dan [perubahan environment](https://vercel.com/docs/environment-variables/managing-environment-variables) menjadi rujukan pengaturan platform.

## Kembali ke pengembangan lokal

Hapus override DATABASE_URL terminal jika masih ada; gunakan .env SQLite lokal lalu `npm run generate`. Jika perlu setup tabel/data awal, `npm run db:setup`. Jangan menjalankan generate Client lain sementara API lokal masih memakainya pada Windows.
