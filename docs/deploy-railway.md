# Deploy Railway + Neon dengan frontend Vercel

Frontend produksi yang diberikan pemilik: `https://timetostudy-olive.vercel.app`. Panduan ini menyiapkan backend Railway dan database Neon; belum menjadi bukti bahwa deployment/koneksi cloud berhasil. Akun lokal tidak otomatis dipindahkan ke produksi.

## 1. Database Neon

1. Buat project Neon tersendiri, misalnya `time-to-study`, agar database aplikasi lama tetap terpisah.
2. Buka **Connect**, pilih branch, database dan role yang akan dipakai produksi.
3. Salin dua connection string dari endpoint/branch/database yang sama: **pooled** (Connection pooling aktif, host mengandung `-pooler`) dan **direct** (pooling dimatikan).
4. Pertahankan parameter SSL dari Neon. Runtime aplikasi memakai pooled; script persiapan memakai direct.

Lihat [koneksi Neon](https://neon.com/docs/get-started/connect-neon). Repo ini memakai Prisma 6; jangan mengganti schema atau mengikuti konfigurasi Prisma 7 hanya untuk deploy.

## 2. Siapkan tabel dan admin dari laptop

Gunakan terminal pada root repo backend. Buat `.env.production` dari `.env.production.example` hanya jika file belum ada; isi melalui editor:

```dotenv
DATABASE_URL="KONEKSI_POOLED_DARI_NEON"
DIRECT_DATABASE_URL="KONEKSI_DIRECT_DARI_NEON"
APP_ORIGIN="https://timetostudy-olive.vercel.app"
SEED_DEMO=false
ADMIN_EMAIL="EMAIL_ADMIN_PILIHANMU"
ADMIN_NAME="Admin Time to Study"
ADMIN_PASSWORD="KATA_SANDI_UNIK_MINIMAL_12_KARAKTER"
```

Contoh di atas adalah placeholder, bukan konfigurasi siap pakai. Jangan commit file `.env.production`; file ini sudah diabaikan Git. `.env` lokal tetap memakai database pengembangan.

```powershell
npm.cmd run generate
npm.cmd run production:check
npm.cmd run production:prepare -- --apply
```

Jika perlu menjalankan `generate` di Windows, hentikan server lokal yang sedang memakai Prisma Client terlebih dahulu. Dependency harus sudah terpasang (`npm.cmd ci` pada checkout baru). `production:check` hanya memvalidasi konfigurasi; `--apply` baru menyambung ke Neon, menerapkan migrasi, mengisi kelas/tips/pertanyaan awal dan membuat admin. Password admin yang sudah tersedia tidak direset. Tidak ada pemindahan data lokal otomatis.

## 3. Service backend Railway

Push perubahan `src/index.js` yang mengaktifkan `0.0.0.0` di produksi. Di Railway, buat service dari **GitHub Repo** dan pilih repo backend. Jika akun Free sudah memiliki project, tambahkan service ke project itu selama slot masih tersedia. Tidak perlu menambahkan PostgreSQL Railway karena database memakai Neon.

Karena frontend/backend sudah menjadi dua repo, Root Directory backend adalah `/` (root repo), bukan `/backend`. Pada Settings service pastikan:

| Pengaturan       | Nilai           |
| ---------------- | --------------- |
| Build Command    | `npm run build` |
| Start Command    | `npm start`     |
| Healthcheck Path | `/api/health`   |

Railway menyediakan `PORT` otomatis; jangan menyalin `PORT=3001` dari `.env` lokal. Build menghasilkan Prisma Client, tidak menjalankan migrasi atau bootstrap admin. Konfigurasi build/deploy diatur lewat dashboard.

Untuk menerapkan perubahan schema pada database Neon yang sudah dipakai, dari repo backend lokal jalankan `npm.cmd run production:prepare -- --migrate-only`. Opsi ini memakai `DIRECT_DATABASE_URL` dari `.env.production` dan hanya menjalankan migrasi yang belum diterapkan; seed kelas dan bootstrap admin tidak dijalankan. Periksa target dan file `.env.production` sebelum menjalankannya.

Tambahkan **Variables** khusus service backend:

| Nama           | Nilai                                                                |
| -------------- | -------------------------------------------------------------------- |
| `DATABASE_URL` | Connection string **pooled** Neon yang sama dengan `.env.production` |
| `APP_ORIGIN`   | `https://timetostudy-olive.vercel.app`                               |
| `NODE_ENV`     | `production`                                                         |
| `SEED_DEMO`    | `false`                                                              |

Untuk Prisma 6, `connection_limit=1` dapat ditambahkan ke pooled URL; pakai `&` jika URL sudah memiliki `?`. `DIRECT_DATABASE_URL` dan `ADMIN_*` tidak dibutuhkan runtime Railway karena persiapan dilakukan dari laptop. Jangan menyalin seluruh `.env` lokal ke Railway.

Deploy, lalu buka **Settings → Networking → Public Networking → Generate Domain**. Gunakan target port yang dilayani proses (`PORT` Railway). Catat domain HTTPS yang dihasilkan. Detail antarmuka dapat berubah; rujukan: [Express pada Railway](https://railway.com/guides/express).

## 4. Hubungkan Vercel

Pada project **frontend** Vercel, tambahkan/ubah environment **Production**:

```dotenv
BACKEND_URL=https://DOMAIN_BACKEND.up.railway.app
```

Ganti dengan domain aktual Railway tanpa `/api` dan tanpa slash terakhir. Lakukan **Redeploy frontend** agar konfigurasi proxy baru diterapkan. Browser tetap meminta `/api/...` pada domain frontend, lalu Vercel meneruskannya ke Railway. Database URL dan password admin tidak dimasukkan ke environment frontend.

## 5. Pemeriksaan setelah deploy

1. `https://DOMAIN_BACKEND.up.railway.app/api/health` harus mengembalikan `{"ok":true}`.
2. `https://timetostudy-olive.vercel.app/api/health` harus mengembalikan respons yang sama melalui proxy.
3. `https://timetostudy-olive.vercel.app/api/state` harus memberikan JSON state publik; ini turut memeriksa akses database/tabel, berbeda dari health yang hanya memeriksa HTTP.
4. Masuk melalui `https://timetostudy-olive.vercel.app/admin/login` menggunakan admin produksi; buat/atur sekolah dan akun guru. Guru dapat membuka kelas, lalu siswa mendaftar pada sekolah aktif/kelas terbuka. Lanjutkan uji simpan/reload, konsultasi/balasan, logout dan penolakan akses lintas peran.

Pemeriksa publik lokal opsional dari root repo **frontend**:

```powershell
npm.cmd run check:deployment -- --url https://timetostudy-olive.vercel.app
```

Jika backend 502, periksa build/start log, `NODE_ENV`, interface `0.0.0.0` dan port domain. Jika state 500/503, periksa koneksi Neon dan hasil migrasi. Jika penulisan 403, cocokkan `APP_ORIGIN` dengan origin frontend persis, tanpa slash terakhir. Jangan melemahkan pemeriksaan Origin atau cookie untuk mengatasi salah konfigurasi.
