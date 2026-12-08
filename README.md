# Time to Study — Backend

> Backend tiga peran dan integrasi PostgreSQL sudah tersedia. [Baca alur dan status terbaru](docs/backend-tahap-pdf.md).

Repo mandiri API Express, Prisma ORM 6, dan validasi Zod. PostgreSQL digunakan untuk lokal, pengujian, dan deploy (misalnya Neon), dengan satu schema Prisma. Repo ini memiliki dependency/lockfile sendiri dan tidak membutuhkan source frontend.

**Status terbaru:** API admin, pemisahan sekolah, pertanyaan berversi, rekap kelas berizin, target/evaluasi, janji BK, laporan XLSX, audit, dan pencatatan izin telah terintegrasi. [Alur dan hasil verifikasi](docs/backend-tahap-pdf.md) juga menjelaskan batas salinan manual, alarm browser, serta pekerjaan materi/validasi penelitian yang masih memerlukan pelaksanaan. [Audit awal](docs/audit-kesesuaian-pdf.md) dipertahankan sebagai snapshot temuan.

## Jalankan lokal

Gunakan Node.js 22.12 atau lebih baru. Semua perintah dari root repo ini:

```powershell
npm.cmd ci
# Hanya jika .env belum tersedia:
Copy-Item .env.example .env
```

Buat database PostgreSQL terlebih dahulu (misalnya time_to_study), lalu isi DATABASE_URL pada .env sesuai user/password/host/database milikmu. PostgreSQL harus aktif. Siswa dapat mendaftar sendiri ke kelas terbuka. Akun guru dibuat oleh admin melalui menu Pengguna; kode undangan lama tidak digunakan. Jangan menimpa .env yang sudah berisi konfigurasi lokal. Lalu:

```powershell
npm.cmd run db:setup
npm.cmd run dev
```

API berjalan di http://127.0.0.1:3001; pemeriksaan HTTP di `/api/health`. Jalankan frontend dari repo/terminal terpisah pada localhost:5173. APP_ORIGIN backend harus menunjuk origin frontend, bukan alamat API backend.

## Deploy Railway + Neon

Untuk frontend yang sudah online di Vercel, ikuti [panduan Railway + Neon](docs/deploy-railway.md). Railway menjalankan `npm start` dengan `NODE_ENV=production` dan `PORT` otomatis; server produksi mendengarkan pada `0.0.0.0`. Setup awal menjalankan `production:prepare -- --apply` ke Neon. Untuk perubahan schema setelahnya, gunakan `production:prepare -- --migrate-only` agar migrasi diterapkan tanpa menjalankan seed atau mengubah akun admin.

## Alternatif deploy backend Vercel + Neon

Lihat [panduan deploy backend](docs/deploy.md). Root Directory `./`, Framework `Other`, Build Command `npm run build`, Output Directory `public`. Adapter `api/index.js` mengekspor `src/app.js`; vercel.json merutekan `/api/*` ke function tersebut.

Build hanya menghasilkan Prisma Client PostgreSQL. Jalankan migrasi dan seed pada database Neon tujuan sebelum memakai aplikasi; Data database lokal tidak dipindah otomatis ke Neon. Environment backend: DATABASE_URL pooled Neon, APP_ORIGIN URL frontend final, SEED_DEMO=false.

Lokal dan deploy memakai Client PostgreSQL yang sama; tidak ada pergantian provider. Perubahan model dibuat lewat `npm.cmd run db:migrate -- --name nama_perubahan`. Frontend memakai proxy `/api` ke domain backend, sehingga cookie HttpOnly tetap disimpan browser pada domain frontend. Tidak perlu melonggarkan SameSite atau menambahkan CORS untuk alur ini.

## Membaca kode

Mulai dari [panduan alur backend](docs/alur-backend.md) dan [struktur repo](docs/struktur-proyek.md). Komentar file/fungsi menjelaskan tujuan dan hubungannya dengan modul lain.

| Bagian                            | Tanggung jawab                                                         |
| --------------------------------- | ---------------------------------------------------------------------- |
| `src/index.js`                    | Membuka port lokal; tidak dipakai adapter Vercel.                      |
| `src/app.js`                      | Merangkai parser, middleware, router, error handler.                   |
| `src/config/`, `src/db/`          | Environment dan Prisma Client.                                         |
| `src/routes/`, `src/validations/` | URL/metode, akses peran, dan validasi Zod.                             |
| `src/services/`, `src/utils/`     | Aturan aplikasi, query/transaksi, password, profil publik, dan error.  |
| `src/middleware/`                 | Origin, session, peran, dan error handler.                             |
| `prisma/`                         | Satu schema PostgreSQL, riwayat migrasi, dan seed.                     |
| `api/`, `public/`, `vercel.json`  | Adapter function, aset statis minimum, dan konfigurasi deployment.     |
| `scripts/`, `tests/`              | Validasi koneksi PostgreSQL, schema tes terisolasi, dan integrasi API. |

## Endpoint

| Endpoint                                        | Akses                                             |
| ----------------------------------------------- | ------------------------------------------------- |
| `GET /api/health`, `GET /api/state`             | Publik; state disaring berdasarkan session/peran. |
| `POST /api/auth/register`, `/login`, `/logout`  | Auth dengan cookie session.                       |
| `PUT /api/student`, `DELETE /api/student/data`  | Siswa pemilik data.                               |
| `PUT /api/school`                               | Guru BK.                                          |
| `POST /api/messages`                            | Siswa.                                            |
| `PATCH /api/messages/:id`, `PATCH /api/account` | Guru BK.                                          |

Endpoint baru `/admin/*`, `/teacher/*`, `/questionnaires`, `/appointments`, dan resource `/student/*` dijelaskan pada [peta API terbaru](docs/backend-tahap-pdf.md). Admin awal dibuat melalui `npm.cmd run admin:create` setelah mengisi ADMIN_EMAIL dan ADMIN_PASSWORD di environment backend.

Sejak 6 Desember 2026, lampiran panduan hanya dikelola admin melalui `GET/PUT /api/admin/materials/:schoolId`. PUT menerima `{revision,guideAttachments}` dan memperbarui lampiran sekolah tanpa menimpa tips/kelas/tindak lanjut. `/api/school` tidak lagi menulis lampiran: payload guru lama hanya diterima bila salinan lampirannya identik; perubahan ditolak 403. Materi tetap berupa tautan dokumen/video atau catatan, bukan upload biner. Tidak diperlukan migrasi database untuk perubahan hak ini.

## Pengujian

```powershell
npm.cmd run generate
npm.cmd test
```

Tes API memakai schema PostgreSQL sementara dan menguji isolasi akun, role, konsultasi, konflik revisi, serta pencabutan berbagi. Untuk menyediakan backend bagi tes browser frontend:

```powershell
npm.cmd run dev:e2e
```

Script membuat schema tts_test_PID_RANDOM dan menerapkan migrasi, lalu mengisi kelas/tips, dan membuka port 3001 dengan APP_ORIGIN localhost:5173 serta akun admin tes untuk membuat guru. Pada terminal frontend jalankan `npm.cmd run test:ui`. Ctrl+C menghentikan backend tes. Tabel aplikasi pada schema public tidak di-reset. TEST_DATABASE_URL opsional dapat menunjuk database khusus tes; jika kosong, helper memakai database development dengan schema terisolasi. User PostgreSQL perlu izin CREATE SCHEMA.

## Upload repo ini

Upload seluruh isi folder backend sebagai root repo GitHub. Sertakan src, api, public, scripts, tests, docs, package.json, package-lock.json, vercel.json, schema/migrasi/seed Prisma, dan .env.example. `.gitignore` mengecualikan .env, node_modules, .tools, database lama dan file pendampingnya, jika masih tersimpan dari versi sebelumnya.

Satu instalasi dapat melayani beberapa sekolah. Guru yang diundang berbagi akses pendampingan hanya di sekolahnya; admin mengelola metadata lintas sekolah. Password di-hash dengan scrypt, session memakai cookie HttpOnly, dan revisi mencegah penimpaan data lama. Pengingat berbunyi di browser frontend; backend hanya menyimpan data pengingat. Berbagi refleksi utama dan salinan refleksi pada pesan memiliki masa hidup yang berbeda, sebagaimana dijelaskan panduan alur.

File prisma/dev.db dari versi lama boleh tetap tersimpan lokal dan diabaikan Git; backend sekarang membaca PostgreSQL melalui DATABASE_URL. Tidak ada pemindahan akun otomatis dari file lama.

## Paket pengujian dan kesiapan rilis

Peta 54 kebutuhan dan formulir/manual test berada di repo frontend pada docs/status-kebutuhan.md dan docs/pengujian/. Persiapan cloud memakai `.env.production` terpisah: `npm.cmd run production:check`, lalu `npm.cmd run production:prepare -- --apply` hanya setelah target database ditinjau. File contoh tersedia sebagai `.env.production.example`; konfigurasi privat tidak dicommit. Lihat [panduan deploy](docs/deploy.md).

## Pembuatan akun

Siswa dapat mendaftar sendiri dengan memilih sekolah aktif dan kelas terbuka serta menyetujui penggunaan data. Admin juga dapat membuatkan akun siswa. Guru BK tidak mendaftar mandiri: buka `/admin/login` sebagai admin → **Pengguna** → **Tambah pengguna** → pilih **Guru BK**, isi nama, email, sekolah dan kata sandi (NIP opsional), lalu simpan. Sampaikan kredensial kepada guru melalui jalur pribadi; guru masuk melalui Login → Guru BK. Akun guru yang sudah terdaftar tetap dapat digunakan. Admin pertama dibuat dengan `npm.cmd run admin:create` di backend; admin berikutnya dapat ditambahkan oleh admin yang sudah masuk.

## Identitas dan penyerahan karya

Created by **Doni Syahtria** (pengembangan web). Konsep, proposal dan HTML awal: **Asyura Nur Agisha**. Lihat [kontribusi](AUTHORS.md), [ketentuan penggunaan](LICENSE.md), [hak pihak ketiga](THIRD_PARTY_NOTICES.md) dan [panduan penyerahan/arsip](docs/penyerahan/README.md).
