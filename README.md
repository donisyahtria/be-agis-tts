# Time to Study — Backend

Repo mandiri API Express, Prisma ORM 6, dan validasi Zod. SQLite digunakan saat lokal; PostgreSQL Neon untuk deploy. Repo ini memiliki dependency/lockfile sendiri dan tidak membutuhkan source frontend.

## Jalankan lokal

Gunakan Node.js 22.12 atau lebih baru. Semua perintah dari root repo ini:

```powershell
npm.cmd ci
# Hanya jika .env belum tersedia:
Copy-Item .env.example .env
```

Isi TEACHER_INVITE_CODE di .env agar guru dapat mendaftar. Jangan menimpa .env yang sudah berisi konfigurasi lokal. Lalu:

```powershell
npm.cmd run db:setup
npm.cmd run dev
```

API berjalan di http://127.0.0.1:3001; pemeriksaan HTTP di `/api/health`. Jalankan frontend dari repo/terminal terpisah pada localhost:5173. APP_ORIGIN backend harus menunjuk origin frontend, bukan alamat API backend.

## Deploy Vercel + Neon

Lihat [panduan deploy backend](docs/deploy.md). Root Directory `./`, Framework `Other`, Build Command `npm run build`, Output Directory `public`. Adapter `api/index.js` mengekspor `src/app.js`; vercel.json merutekan `/api/*` ke function tersebut.

Build hanya menghasilkan Prisma Client PostgreSQL. Jalankan migrasi dan seed pada database Neon tujuan sebelum memakai aplikasi; SQLite lokal tidak dipindah otomatis ke Neon. Environment backend: DATABASE_URL pooled Neon, APP_ORIGIN URL frontend final, TEACHER_INVITE_CODE, SEED_DEMO=false.

Setelah menghasilkan Client PostgreSQL, jalankan `npm.cmd run generate` untuk kembali ke SQLite lokal sebelum tes atau dev. Frontend memakai proxy `/api` ke domain backend, sehingga cookie HttpOnly tetap disimpan browser pada domain frontend. Tidak perlu melonggarkan SameSite atau menambahkan CORS untuk alur ini.

## Membaca kode

Mulai dari [panduan alur backend](docs/alur-backend.md) dan [struktur repo](docs/struktur-proyek.md). Komentar file/fungsi menjelaskan tujuan dan hubungannya dengan modul lain.

| Bagian                            | Tanggung jawab                                                        |
| --------------------------------- | --------------------------------------------------------------------- |
| `src/index.js`                    | Membuka port lokal; tidak dipakai adapter Vercel.                     |
| `src/app.js`                      | Merangkai parser, middleware, router, error handler.                  |
| `src/config/`, `src/db/`          | Environment dan Prisma Client.                                        |
| `src/routes/`, `src/validations/` | URL/metode, akses peran, dan validasi Zod.                            |
| `src/services/`, `src/utils/`     | Aturan aplikasi, query/transaksi, password, profil publik, dan error. |
| `src/middleware/`                 | Origin, session, peran, dan error handler.                            |
| `prisma/`                         | Kedua schema, migrasi PostgreSQL, seed; SQLite lokal diabaikan Git.   |
| `api/`, `public/`, `vercel.json`  | Adapter function, aset statis minimum, dan konfigurasi deployment.    |
| `scripts/`, `tests/`              | Setup SQLite, server tes browser, dan integrasi API.                  |

## Endpoint

| Endpoint                                        | Akses                                             |
| ----------------------------------------------- | ------------------------------------------------- |
| `GET /api/health`, `GET /api/state`             | Publik; state disaring berdasarkan session/peran. |
| `POST /api/auth/register`, `/login`, `/logout`  | Auth dengan cookie session.                       |
| `PUT /api/student`, `DELETE /api/student/data`  | Siswa pemilik data.                               |
| `PUT /api/school`                               | Guru BK.                                          |
| `POST /api/messages`                            | Siswa.                                            |
| `PATCH /api/messages/:id`, `PATCH /api/account` | Guru BK.                                          |

## Pengujian

```powershell
npm.cmd run generate
npm.cmd test
```

Tes API memakai SQLite sementara dan menguji isolasi akun, role, konsultasi, konflik revisi, serta pencabutan berbagi. Untuk menyediakan backend bagi tes browser frontend:

```powershell
npm.cmd run dev:e2e
```

Script membuat database tes berdasarkan PID, mengisi kelas/tips, dan membuka port 3001 dengan APP_ORIGIN localhost:5173 serta undangan `e2e-test-only`. Pada terminal frontend jalankan `npm.cmd run test:ui`. Ctrl+C menghentikan backend tes; database lokal pengguna tidak diubah.

## Upload repo ini

Upload seluruh isi folder backend sebagai root repo GitHub. Sertakan src, api, public, scripts, tests, docs, package.json, package-lock.json, vercel.json, schema/migrasi/seed Prisma, dan .env.example. `.gitignore` mengecualikan .env, node_modules, .tools, database SQLite dan file pendampingnya.

Satu instalasi melayani satu sekolah/kelompok tugas. Guru yang diundang berbagi akses pendampingan pada instalasi tersebut. Password di-hash dengan scrypt, session memakai cookie HttpOnly, dan revisi mencegah penimpaan data lama. Pengingat berbunyi di browser frontend; backend hanya menyimpan data pengingat. Berbagi refleksi utama dan salinan refleksi pada pesan memiliki masa hidup yang berbeda, sebagaimana dijelaskan panduan alur.
