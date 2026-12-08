# Panduan membaca alur backend
> Perluasan tiga peran, multi-sekolah, dan resource baru dijelaskan pada [alur terbaru](backend-tahap-pdf.md). Alur file lama di bawah tetap menjadi pendamping pembacaan.

Mulai dari [prepare-local.mjs](../scripts/prepare-local.mjs) jika sedang menyiapkan database, atau [index.js](../src/index.js) jika ingin mengikuti request saat aplikasi berjalan. Panduan ini mengikuti kode yang tersedia di proyek, termasuk jalur gagal dan hubungan ke frontend.

## 1. Bedakan tiga waktu eksekusi

| Tahap           | Pemicu dari root repo backend | Yang terjadi                                                                                      |
| --------------- | ----------------------------- | ------------------------------------------------------------------------------------------------- |
| Persiapan lokal | `npm.cmd run db:setup`        | Memeriksa URL PostgreSQL, menghasilkan Prisma Client, menerapkan migrasi, lalu mengisi data awal. |
| Startup         | `npm.cmd run dev`             | Memuat konfigurasi, merangkai Express, lalu membuka port HTTP.                                    |
| Setiap request  | Browser mengakses `/api/...`  | Memeriksa request/session, menjalankan route yang cocok, lalu mengembalikan respons JSON.         |

`prepare-local.mjs` dan `seed.js` merupakan proses persiapan. Keduanya tidak dijalankan setiap kali siswa login atau menyimpan tugas. Service baru melakukan pekerjaannya saat route memanggil fungsi terkait; mengimpor sebuah fungsi belum berarti menjalankan isi fungsi itu.

## 2. Urutan baca yang disarankan

| Urutan | File                                                                                                                          | Fokus saat membaca                                                  |
| ------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 1      | [package.json](../package.json)                                                                                               | Perintah apa yang menjalankan file mana?                            |
| 2      | [scripts/prepare-local.mjs](../scripts/prepare-local.mjs)                                                                     | Bagaimana URL PostgreSQL diperiksa sebelum migrasi?                 |
| 3      | [prisma/schema.prisma](../prisma/schema.prisma) dan [seed.js](../prisma/seed.js)                                              | Data apa yang disimpan dan apa isi awalnya?                         |
| 4      | [config/env.js](../src/config/env.js)                                                                                         | Dari mana port, URL database, dan konfigurasi lain berasal?         |
| 5      | [src/index.js](../src/index.js)                                                                                               | Di mana port dibuka?                                                |
| 6      | [src/app.js](../src/app.js)                                                                                                   | Dalam urutan apa middleware dan router dipasang?                    |
| 7      | [middleware/security.js](../src/middleware/security.js) dan [session.js](../src/middleware/session.js)                        | Apa yang diperiksa sebelum route berjalan?                          |
| 8      | [routes/index.js](../src/routes/index.js)                                                                                     | Bagaimana alamat `/api/...` dipetakan ke fitur?                     |
| 9      | [routes/auth.routes.js](../src/routes/auth.routes.js)                                                                         | Ikuti satu fitur terlebih dahulu: daftar atau login.                |
| 10     | [validations/auth.schema.js](../src/validations/auth.schema.js) → [services/auth.service.js](../src/services/auth.service.js) | Input diperiksa di mana, lalu aturan akun dijalankan di mana?       |
| 11     | [services/session.service.js](../src/services/session.service.js) dan [db/prisma.js](../src/db/prisma.js)                     | Bagaimana identitas login dan query database bekerja?               |
| 12     | [services/state.service.js](../src/services/state.service.js)                                                                 | Bagaimana data yang berbeda dikirim ke siswa, guru, dan pengunjung? |
| 13     | Route, schema, dan service fitur lain pada tabel di bawah                                                                     | Terapkan pola yang sama untuk simpan tugas, pesan, dan pengaturan.  |
| 14     | [middleware/error-handler.js](../src/middleware/error-handler.js) dan [tests/api.test.js](../tests/api.test.js)               | Ke mana error pergi, dan bagaimana alur ini dibuktikan?             |

Komentar di awal file menggunakan pola **TUJUAN**, **DIPANGGIL DARI**, dan **TERHUBUNG KE**. Komentar di atas fungsi menjelaskan masukannya, hasilnya, dan siapa yang memakainya. Komentar di dalam fungsi menjelaskan keputusan penting seperti pemeriksaan revisi atau transaksi.

## 3. Persiapan PostgreSQL

Lokal, tes, dan deploy memakai PostgreSQL dengan satu file `prisma/schema.prisma`. Siapkan database terlebih dahulu di PostgreSQL/pgAdmin, lalu isi DATABASE_URL pada .env. Contoh URL ada pada [.env.example](../.env.example); gunakan nama/user/password milikmu. Jika memakai contoh nama database, buat `time_to_study`. Nama database lokal yang sudah kamu konfigurasi dapat berbeda.

Jalankan dari root repo backend:

```text
npm.cmd run db:setup
  → node scripts/prepare-local.mjs
  → prisma generate
  → prisma migrate deploy
  → node prisma/seed.js
```

Tanda `&&` pada package.json berarti tahap berikutnya hanya berjalan jika sebelumnya berhasil. PostgreSQL harus aktif, database harus tersedia, dan user koneksi harus boleh membuat tabel/schema yang dibutuhkan. Setup tidak mereset data.

### prepare-local.mjs

File ini memuat konfigurasi lalu memeriksa DATABASE_URL melalui `new URL()`. Protokol harus `postgresql:` atau `postgres:`, host terisi, dan nama database tersedia pada pathname. URL yang tidak benar dihentikan sebelum migrasi. Script tidak membuat file database dan tidak mencetak password.

### Generate dan migrasi

`schema.prisma` mendeskripsikan model, kolom, relasi, index, serta provider PostgreSQL. `prisma generate` menghasilkan Client yang dipakai src/db/prisma.js. Runtime tidak membaca ulang schema untuk setiap request.

`prisma migrate deploy` menerapkan riwayat SQL yang belum dijalankan pada database tujuan. Lokal, tes, dan produksi menggunakan migrasi yang sama di prisma/migrations. Untuk membuat migrasi baru saat model berubah, gunakan `npm.cmd run db:migrate -- --name nama_perubahan` di lingkungan development. Jangan mengedit migrasi lama yang sudah diterapkan.

Build juga memakai `prisma generate`; tidak ada pergantian provider atau generate khusus PostgreSQL lain. Build tidak otomatis menjalankan migrasi/seed pada database produksi.

### seed.js

Seed membuat kelas X-1, XI-2, XII-1, lalu satu record `SchoolState` beserta tips awal. `upsert` berarti mencari berdasarkan key: jika ada, lakukan `update`; jika belum ada, lakukan `create`. Seed memakai `update: {}` sehingga menjalankannya ulang tidak mengganti konten atau status kelas yang telah diubah.

Jika `SEED_DEMO=true`, seed juga membuat akun demo dengan password yang telah di-hash. Pemeriksaan `NODE_ENV` menolak pembuatan demo ketika nilainya `production`. Setelan normal proyek adalah `SEED_DEMO=false`.

`prisma.$disconnect()` menutup client setelah proses seed selesai. Server HTTP tidak memanggilnya setelah setiap request karena client masih dipakai untuk request berikutnya.

## 4. Startup server

```text
npm.cmd run dev (di root repo backend)
  → node --watch src/index.js
    → config/env.js: muat .env milik backend
    → app.js: rangkai Express
    → app.listen(...): buka port 3001 secara default
```

Frontend dijalankan sendiri dari repo frontend melalui terminal lain. Tidak ada script induk yang memasang dependency atau menyalakan kedua repo.

Import ES modules menyelesaikan pemuatan dependency sebelum badan modul pemanggil dijalankan. Itulah sebabnya konfigurasi tersedia sebelum client dan server dipakai. `db/prisma.js` juga mengimpor konfigurasi secara eksplisit agar tidak bergantung pada siapa yang lebih dahulu mengimpornya.

`app.js` sengaja mengekspor aplikasi tanpa membuka port. Saat lokal, `index.js` yang membuka port. Saat tes, file pengujian membuka port acak. Saat deploy, [api/index.js](../api/index.js) mengekspor aplikasi yang sama kepada Vercel, dan platform yang menerima koneksinya.

### Konfigurasi yang menghubungkan file

| Nilai                   | Dibaca/dipakai oleh                                   | Makna                                                                                 |
| ----------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Prisma melalui environment; prepare-local untuk lokal | Connection string PostgreSQL lokal/hosting. Tidak dikirim ke frontend.                |
| `PORT`                  | `config/env.js` → `index.js`                          | Port server HTTP lokal; default 3001.                                                 |
| `APP_ORIGIN`            | `config/env.js` → `middleware/security.js`            | Alamat frontend yang boleh mengirim perubahan data, misalnya `http://localhost:5173`. |
| `SEED_DEMO`             | `prisma/seed.js`                                      | Menentukan apakah akun demo dibuat saat seed.                                         |
| `NODE_ENV` dan `VERCEL` | `config/env.js`, Prisma client, app, dan seed         | Membedakan perilaku pengembangan/produksi; lihat kondisi di masing-masing file.       |

`config/env.js` membaca file `.env` memakai path relatif terhadap lokasi modulnya. Nilai environment yang sudah disediakan terminal, pengujian, atau hosting tidak ditimpa oleh dotenv. Objek `env` adalah kumpulan konfigurasi JavaScript. Sementara `env("DATABASE_URL")` di schema adalah sintaks Prisma untuk membaca environment; keduanya bukan pemanggilan fungsi yang sama.

## 5. Perjalanan satu request

Saat lokal, browser mengakses Vite di port 5173. Konfigurasi `vite.config.js` pada repo frontend meneruskan `/api` ke alamat `BACKEND_URL` (default port 3001). Saat deploy, Vercel frontend melakukan proxy ke domain backend. `vercel.json` milik repo backend kemudian meneruskan `/api` ke adapter function. Cookie tetap terlihat oleh browser pada domain frontend; `APP_ORIGIN` backend harus berisi origin frontend yang dipakai. Lihat [deploy backend](deploy.md).

```mermaid
flowchart TD
  Browser[Browser: request /api] --> Entry[Proxy Vite atau function Vercel]
  Entry --> Json[app.js: parse body JSON]
  Json --> Security[apiSecurity: header dan Origin]
  Security --> Session[attachSession: kenali cookie]
  Session --> Router[routes/index.js: pilih endpoint]
  Router --> Role[Middleware peran jika endpoint terlindungi]
  Role --> Validation[Schema Zod: parse input bila diperlukan]
  Validation --> Service[Service: aturan aplikasi]
  Service --> Prisma[db/prisma.js: query atau transaksi]
  Prisma --> Database[(Database)]
  Database --> Service
  Service --> Response[Route: status dan JSON]
  Response --> Browser
  Json -. error .-> Error[errorHandler: status dan pesan error]
  Security -. error .-> Error
  Session -. error .-> Error
  Role -. error .-> Error
  Validation -. error .-> Error
  Service -. error .-> Error
  Error --> Browser
```

Urutan `app.use()` di `app.js` menentukan urutan pemeriksaan. Parser mengisi `req.body`, `apiSecurity` memeriksa Origin pada request penulisan, lalu `attachSession` mencari identitas. Router mengirim request ke domain yang sesuai. `errorHandler` berada setelah route supaya dapat menerima error dari tahap sebelumnya.

Beberapa endpoint publik tidak memasang pemeriksaan peran. GET tanpa body juga tidak memerlukan schema input. Tabel endpoint di bawah menunjukkan pemeriksaan yang benar-benar digunakan.

### Isi req, res, dan next

| Istilah                     | Asal dan contoh                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `req.body`                  | JSON dari browser setelah parser. Contoh `{ email, password, role }`. Jangan langsung menganggapnya valid. |
| `req.params`                | Bagian dinamis URL. `/messages/1796000000000` menghasilkan `req.params.id`.                                |
| `req.headers.cookie`        | Header cookie dari browser, dibaca service session.                                                        |
| `req.get('origin')`         | Header asal request yang dibandingkan dengan `APP_ORIGIN`.                                                 |
| `req.user`                  | Ditambahkan middleware setelah session ditemukan; identitas ini bukan field yang dipercaya dari body.      |
| `req.sessionHash`           | Hash session aktif yang ditambahkan middleware untuk logout/pencabutan session.                            |
| `res.status(...).json(...)` | Menentukan status dan mengakhiri request dengan respons JSON.                                              |
| `next()`                    | Melanjutkan ke middleware/handler berikutnya.                                                              |
| `next(error)`               | Melompat ke penanganan error. `throw` pada async route juga diteruskan oleh Express 5.                     |

`async` menandai fungsi yang mengembalikan Promise. `await` menunggu hasil operasi seperti query atau hashing sebelum melanjutkan pernyataan berikutnya. `Promise.all()` digunakan ketika beberapa pembacaan database tidak saling membutuhkan hasil satu sama lain.

## 6. Daftar endpoint dan pasangan kodenya

Awalan `/api` dipasang `app.js`. `routes/index.js` menambahkan `/auth`, `/student`, dan seterusnya. Jadi `router.post('/login')` pada auth router menghasilkan `POST /api/auth/login`.

| Endpoint                   | Akses                                | Validasi                | Service/fungsi                              | Respons berhasil                                                                      |
| -------------------------- | ------------------------------------ | ----------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /api/health`          | Publik                               | Tidak ada body          | Handler langsung di `routes/index.js`       | 200 `{ ok: true }`; tujuan route ini memeriksa respons HTTP, bukan kelengkapan tabel. |
| `GET /api/state`           | Publik, isi sesuai session           | Tidak ada body          | `state.service.js`: `getApplicationState()` | 200 `{ user, db, revision, schoolRevision }`.                                         |
| `POST /api/auth/register`  | Pengunjung dengan peran siswa | `registration`          | `registerUser()` → `createSession()`        | 201, cookie session dan profil publik.                                                |
| `POST /api/auth/login`     | Pengunjung                           | `authInput`             | `loginUser()` → `createSession()`           | 200, cookie session dan profil publik.                                                |
| `POST /api/auth/logout`    | Session opsional                     | Tidak ada body          | `deleteSession()`                           | 200 `{ ok: true }` dan penghapusan cookie.                                            |
| `PUT /api/student`         | Siswa login                          | `studentUpdate`         | `updateStudent()`                           | 200 `{ revision: versiBaru }`.                                                        |
| `DELETE /api/student/data` | Siswa login                          | Tidak ada body          | `clearStudentData()`                        | 200 `{ ok: true }`.                                                                   |
| `PUT /api/school`          | Guru login                           | `schoolUpdate`          | `updateSchool()`                            | 200 `{ revision: versiBaru }`.                                                        |
| `POST /api/messages`       | Siswa login                          | `messageInput`          | `sendMessage()`                             | 201 untuk baru, 200 untuk retry yang sama.                                            |
| `PATCH /api/messages/:id`  | Guru login                           | `replyInput` untuk body | `updateMessage()`                           | 200 `{ ok: true }`.                                                                   |
| `PATCH /api/account`       | Guru login                           | `accountInput`          | `updateAccount()` → `publicUser()`          | 200 `{ user: profilPublik }`.                                                         |

## 7. Alur daftar, login, session, dan logout

Saat admin membuat sekolah lewat `POST /api/admin/schools`, `admin.service.js` membuat
`SchoolState`, pertanyaan awal, serta kelas terbuka X, XI, dan XII dalam transaksi yang sama.
Migrasi `20261208164153_default_school_classes` mengisi tingkat kelas yang belum ada pada
sekolah lama; `ON CONFLICT DO NOTHING` mempertahankan kelas dan statusnya yang sudah tersimpan.

### Daftar

```text
auth.routes.js: POST /register
  → registration.parse(req.body)
  → auth.service.js: registerUser(input)
      tolak peran selain siswa; guru/admin dibuat lewat POST /admin/users
      siswa: pastikan sekolah aktif, cari Classroom + pastikan open=true
      → password.js: hashPassword(password)
      → student.schema.js: emptyStudent()
      → prisma.user.create()
  → auth.routes.js: respondWithSession(user, res, 201)
      → session.service.js: createSession(user.id)
      → res.cookie(...)
      → publicUser(user)
      → res.status(201).json({ user: ... })
```

Schema memeriksa bentuk input, misalnya email, panjang password, peran, dan `consent=true`. Service memeriksa aturan yang membutuhkan database, seperti sekolah aktif dan kelas terbuka. Persetujuan divalidasi ketika daftar dan dicatat di ConsentRecord memakai waktu server dan versi persetujuan. Guru dan admin tidak dapat didaftarkan melalui route publik. Role selain siswa ditolak validasi dengan 400; service juga memiliki guard 403 jika dipanggil langsung. Akun guru/admin dibuat melalui `POST /admin/users` dengan session admin aktif; akun siswa juga dapat dibuat oleh admin bila diperlukan. Kode undangan lama tidak lagi dibaca.

`hashPassword()` menghasilkan `salt:hash` dengan scrypt. Salt acak membuat password sama pada akun berbeda menghasilkan hash yang berbeda. Hasil fungsi disimpan sebagai `User.passwordHash`; password asli tidak dimasukkan ke record User.

### Login

`authInput.parse()` memvalidasi body, lalu `loginUser()` mencari akun berdasarkan email. `verifyPassword()` mengambil salt yang tersimpan, menghitung hash dari password percobaan, dan membandingkan hasilnya. Pilihan peran login juga harus cocok dengan `User.role`.

Jika email tidak ditemukan, kode tetap menjalankan scrypt memakai fallback hash sebelum menolak login. Jika berhasil, route menjalankan `respondWithSession()` seperti saat daftar, tetapi statusnya 200.

### Session pada request berikutnya

1. `createSession()` menghasilkan token acak dan batas waktu tujuh hari.
2. Database menyimpan SHA-256 token dalam `Session.tokenHash` beserta `userId` dan `expiresAt`.
3. Route mengirim token asli sebagai cookie `tts_session` dengan opsi dari session service.
4. Browser mengirim cookie itu pada request berikutnya ke aplikasi.
5. `attachSession()` meminta `findSession()` membaca token, menghitung hash, mencari Session beserta User, dan memeriksa kedaluwarsa.
6. Jika valid, middleware memasang `req.user` dan `req.sessionHash`. Jika tidak, request tetap bisa menuju endpoint publik sebagai pengunjung.
7. Endpoint terlindungi menjalankan `signedIn()`; ketiadaan identitas menghasilkan 401. Setelah itu `teacherOnly()` atau `studentOnly()` memeriksa peran dan dapat menghasilkan 403.

Cookie HttpOnly membatasi pembacaan dari JavaScript browser. `sameSite: 'strict'` mengatur pengiriman lintas situs, sedangkan `secure` aktif pada produksi. Pengaturan cookie bukan pengganti pemeriksaan peran pada server.

### Logout dan perubahan password

Logout memakai hash session yang dikenali middleware untuk menghapus record Session, lalu route menghapus cookie di browser. Akun dan data belajar tetap ada.

Saat guru mengganti password, `account.service.js` membuat hash baru dan menghapus session lain milik akun yang sama. Session yang sedang dipakai dipertahankan melalui kondisi `tokenHash: { not: sessionHash }`.

## 8. Alur GET /state dan privasi data

`state.service.js` adalah tempat utama membaca bentuk data yang dikirim ke frontend. Nama properti respons `db` berarti kumpulan data tampilan; properti ini bukan Prisma Client atau koneksi database.

| Pengguna   | Data yang disusun                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Pengunjung | Kelas, tips yang terbit, dan lampiran panduan publik. Tidak berisi data belajar siswa atau inbox guru.                                   |
| Siswa      | Data publik, `User.data` miliknya sendiri, serta pesan miliknya sebagai `outbox`.                                                        |
| Guru       | Data sekolah, jumlah siswa per kelas, pesan konsultasi, tips termasuk draf, tindak lanjut/pengingat guru, dan konten yang siswa bagikan. |

Di cabang guru, service membaca data siswa di server untuk memilih catatan dengan `share=true` dan refleksi dengan `refl.share=true` lewat `sharedEntries()`. Objek data pribadi itu tidak dikirim mentah sebagai `db.students` kepada guru. Balasan/pesan diambil dari tabel Message.

Nama pada refleksi utama disamarkan menjadi “Tanpa nama (kelas)”. Ini tidak menjamin anonim penuh karena isi dan kelas masih bisa mengenalkan seseorang. Pesan konsultasi menampilkan nama dan kelas pengirim agar guru dapat merespons.

`publicUser()` adalah penyaring profil yang digunakan bersama. Fungsi ini hanya mengembalikan `role`, `name`, `email`, `cls`, dan `school`; bukan passwordHash atau data internal akun.

## 9. Alur menyimpan data dan arti revision

Contoh request siswa setelah mempunyai session:

```json
{
  "revision": 0,
  "data": {
    "goal": "Membaca satu subbab",
    "plan": { "SenSore": "Belajar" },
    "tasks": [],
    "bkReminders": [],
    "notes": [],
    "refl": null,
    "habit": null,
    "focus": 0,
    "distractions": [],
    "environment": []
  }
}
```

Request ini menuju `PUT /api/student`, melewati `signedIn` dan `studentOnly`, kemudian `studentUpdate.parse()`. `updateStudent()` memakai ID dari `req.user.id` dan melakukan update dengan kondisi **ID cocok dan revision cocok**.

Jika berhasil, revision dinaikkan dari 0 menjadi 1 dan responsnya `{ "revision": 1 }`. Frontend menyimpan versi baru itu untuk perubahan berikutnya.

Contoh konflik: tab A dan B sama-sama membaca versi 3. Tab A menyimpan lebih dulu sehingga database menjadi versi 4. Ketika tab B mengirim versi 3, `updateMany()` tidak menemukan record yang cocok, `count` menjadi 0, lalu service melempar 409. Browser perlu mengambil data terbaru sebelum melanjutkan.

| Versi                  | Pemilik di database    | Dikirim/dibaca melalui                                                    |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------- |
| `User.revision`        | Data belajar satu akun | `/state`: `revision`; `/student`: `revision`.                             |
| `SchoolState.revision` | Data bersama sekolah   | `/state`: `schoolRevision` untuk guru; `/school`: field input `revision`. |
| `Message.revision`     | Satu pesan konsultasi  | Setiap item inbox guru; input PATCH pesan.                                |

Ketiga revisi terpisah. Mengirim pesan baru tidak menaikkan revisi data belajar. Mengubah tips tidak menaikkan revisi pesan.

### Pembaruan sekolah

`schoolUpdate` memeriksa kelas, tips, tindak lanjut, dan pengingat guru. `updateSchool()` memakai `prisma.$transaction(async tx => ...)`: memperbarui SchoolState dengan pemeriksaan versi, lalu melakukan upsert kelas. Jika salah satu operasi gagal, perubahan dalam transaksi dibatalkan. Lampiran tidak lagi ditulis oleh guru; `guideAttachments` opsional dari frontend lama hanya diterima jika identik dengan data server, selain itu 403.

Nama field API admin `guideAttachments` dipetakan ke kolom `attachments` melalui `materials.service.js`; `guruReminders` dari API guru dipetakan ke `reminders`. Keduanya bukan tabel tambahan. `GET/PUT /admin/materials/:schoolId` memakai `adminOnly`, schema `materials.schema.js`, kunci sekolah dan revisi SchoolState; hanya field lampiran yang diperbarui dan audit `materials.update` dicatat tanpa isi lampiran. Daftar kelas dalam input guru dipakai untuk membuat/memperbarui, bukan menghapus kelas yang tidak tercantum.

### Penghapusan data siswa

`clearStudentData()` menjalankan penghapusan Message milik siswa dan penggantian `User.data` dengan `emptyStudent()` dalam satu transaksi. Revision akun dinaikkan, tetapi record User dan session tidak dihapus. Akun masih bisa dipakai. Salinan yang sudah dibaca/disimpan di luar aplikasi tidak dapat ditarik oleh operasi database ini.

## 10. Alur konsultasi dan berbagi refleksi

```text
Siswa: POST /api/messages
  → signedIn → studentOnly → messageInput.parse()
  → sendMessage(req.user, input)
      cek Message dengan id yang sama
      jika retry dengan pemilik/topik/isi cocok: created=false
      validasi recipientId sebagai guru aktif pada sekolah yang sama
      jika pesan baru: simpan studentId, recipientId, dan sharedText bila diminta
  → route mengirim 201 atau 200

Guru: GET /api/state
  → db.inbox memuat pesan tanpa tujuan lama atau pesan dengan recipientId milik guru itu

Guru: PATCH /api/messages/:id
  → signedIn → teacherOnly → replyInput.parse()
  → updateMessage(id, input): cocokkan id + revision, simpan reply/status
  → route mengirim 200

Siswa: GET /api/state melalui Perbarui data
  → state service membaca Message miliknya dan memasukkannya ke outbox
  → frontend menampilkan balasan
```

`db.gurus` untuk siswa hanya berisi ID dan nama guru aktif di sekolah akun tersebut. Formulir memilih salah satunya sebagai `recipientId`; backend memvalidasi sekolah dan peran sebelum menyimpan. Pesan baru hanya tampil di inbox guru yang dituju. Pesan lama (`recipientId = null`) tetap tampil ke semua guru BK sekolah agar riwayat yang ada tetap dapat ditangani. `recipientId` opsional pada API untuk kompatibilitas klien lama.

ID Message berupa string yang dikirim frontend agar server mengenali retry. ID yang sudah digunakan untuk pemilik, tujuan, topik, atau isi berbeda menghasilkan 409. Retry yang cocok mengembalikan hasil pesan yang sudah ada; tidak mengedit pesan itu sebagai pengiriman baru.

Ada dua jalur berbagi yang berbeda:

| Bentuk berbagi                  | Sumber                                            | Jika izin refleksi utama dimatikan                                                  |
| ------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Refleksi/catatan dibagikan      | `User.data.refl.share` atau `notes[].share`       | Tidak dipilih lagi oleh `sharedEntries()` pada pembacaan state berikutnya.          |
| Refleksi dilampirkan pada pesan | Salinan di `Message.sharedText` ketika POST pesan | Salinan dalam pesan tetap ada; reset data belajar/pesan menghapusnya dari aplikasi. |

Server mengambil salinan refleksi dari User yang dikenali session. Browser mengirim pilihan `shareReflection`, bukan menentukan user lain sebagai sumber refleksi.

## 11. Model database dan isi JSON

```mermaid
erDiagram
  User ||--o{ Session : memiliki
  User ||--o{ Message : mengirim
  User o|--o{ Message : menerima
```

Diagram inti di atas hanya menunjukkan hubungan User, Session dan Message. Pada schema terbaru, Classroom, SchoolState dan User juga terhubung ke School melalui schoolId. Nama kelas unik dalam sekolah. User.cls dicocokkan pada level aplikasi, sedangkan User.school hanya teks profil legacy. Batas akses adalah relasi schoolId, bukan teks profil. Resource baru dan model lengkap dijelaskan pada backend-tahap-pdf.md.

| Model         | Peran                                                       | Pembaca/penulis utama                                   |
| ------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| `User`        | Akun, hash password, data belajar, dan revisinya            | Auth, student, account, dan state service.              |
| `Session`     | Hash token login, pemilik, dan kedaluwarsa                  | Session service; account service mencabut session lain. |
| `Classroom`   | Nama kelas dan status pendaftaran                           | Seed, auth service, school service, state service.      |
| `SchoolState` | Satu record per sekolah untuk konten bersama                   | Seed, school service, state service.                    |
| `Message`     | Konsultasi siswa, salinan refleksi, balasan/status terakhir | Message service, state service, reset data siswa.       |

Field `User.sessions`, `User.messages`, dan `User.receivedMessages` pada schema adalah field relasi Prisma. Foreign key fisiknya berada pada `Session.userId`, `Message.studentId`, dan `Message.recipientId`. Penghapusan siswa menghapus pesannya; penghapusan guru tujuan mengosongkan penerima agar riwayat pesan tetap tersimpan dan dapat dilihat sekolah. Endpoint reset data belajar saat ini tidak menghapus User.

### Data belajar: User.data

| Field                         | Bentuk dan arti                                                   | Diperiksa oleh                                                               |
| ----------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `goal`                        | Teks tujuan belajar                                               | `studentData` pada student.schema.js.                                        |
| `plan`                        | Objek key seperti `SenSore`, value seperti `Belajar`              | Key dan jenis aktivitas dibatasi schema.                                     |
| `tasks`                       | Array `{ id, t, imp, urg, done, day, date, time, remind, fired }` | `task` pada common.schema.js.                                                |
| `bkReminders`                 | Pengingat pribadi siswa `{ id, topic, day, date, time, fired }`   | `reminder` pada common.schema.js.                                            |
| `notes`                       | Rangkuman `{ id, t, b, share }`                                   | student.schema.js.                                                           |
| `refl`                        | `null` atau `{ a: [jawaban1, jawaban2, jawaban3], share }`        | student.schema.js.                                                           |
| `habit`                       | `null` atau enam angka jawaban 1–4                                | student.schema.js.                                                           |
| `focus`                       | Jumlah menit fokus                                                | Server memeriksa tipe/rentang; timer dan penghitungnya berjalan di frontend. |
| `distractions`, `environment` | Pilihan checklist fokus/lingkungan                                | student.schema.js.                                                           |

Singkatan mengikuti kontrak HTML awal: `t` = judul, `b` = isi, `a` = jawaban, `imp` = penting, `urg` = mendesak, `n` = nama kelas, `cls` = kelas akun, dan `pub` = terbit. `done` menandai tugas selesai; `fired` menandai browser sudah memproses pengingat. API menyimpan pengingat; tidak menjalankan alarm HP dari server.

`outbox` yang terlihat di state siswa disusun dari tabel Message, bukan disimpan ulang dalam User.data. `studentData` hanya menerima field yang didefinisikan schema; field lain pada objek input dibuang oleh `z.object()` default.

### Data bersama: SchoolState

| Kolom         | Bentuk                                           | Nama dalam API     |
| ------------- | ------------------------------------------------ | ------------------ |
| `content`     | Tips `{ id, t, b, pub }`                         | `content`          |
| `follow`      | Tindak lanjut `{ id, text, done }`               | `follow`           |
| `attachments` | Objek topik `0`–`8` berisi metadata/URL lampiran | `guideAttachments` |
| `reminders`   | Daftar pengingat guru                            | `guruReminders`    |

`Message.reply` menyimpan satu balasan terkini. PATCH berikutnya mengganti nilainya; proyek belum memiliki tabel riwayat percakapan multi-balasan.

## 12. Validasi, utility, dan jalur error

| File                                                      | Bagian yang perlu dipahami                                                                         |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [common.schema.js](../src/validations/common.schema.js)   | Aturan dasar teks, ID angka, tanggal `YYYY-MM-DD`, jam `HH:mm`, revisi, tugas, pengingat, dan URL. |
| [auth.schema.js](../src/validations/auth.schema.js)       | Login dan perluasan input daftar, normalisasi email, peran, persetujuan.                           |
| [student.schema.js](../src/validations/student.schema.js) | Bentuk data pribadi dan fungsi `emptyStudent()`.                                                   |
| [school.schema.js](../src/validations/school.schema.js)   | Kelas unik, konten sekolah, lampiran, dan pengingat guru.                                          |
| [message.schema.js](../src/validations/message.schema.js) | Input pesan baru dan perubahan balasan/status.                                                     |
| [account.schema.js](../src/validations/account.schema.js) | Profil guru; password kosong berarti tidak menggantinya.                                           |
| [password.js](../src/utils/password.js)                   | `hashPassword()` untuk simpan, `verifyPassword()` untuk login.                                     |
| [errors.js](../src/utils/errors.js)                       | `httpError(status, message)` membuat error yang membawa status HTTP.                               |
| [user.js](../src/utils/user.js)                           | `publicUser()` memilih field profil untuk respons.                                                 |

`schema.parse(req.body)` menghasilkan data valid/ternormalisasi atau melempar `ZodError`. Validasi bentuk data tidak memeriksa kepemilikan akun; itu tugas session, middleware peran, dan service. Sebaliknya, session valid tidak menjamin body benar, sehingga keduanya tetap diperlukan.

Tanggal/jam pengingat disimpan sebagai nilai input tanpa zona waktu. Pemeriksaan tanggal pada schema memastikan format tanggal, bukan menolak semua tanggal lampau. URL hanya diperiksa format/protokol http/https; validasi ini tidak mengunjungi situs atau menilai isi link.

```text
Route: schema.parse() gagal / Service: throw httpError(...) / Query Prisma gagal
  → Express meneruskan error
  → error-handler.js memilih status dan pesan
  → { error: "pesan" } kembali ke frontend
```

| Status | Contoh di kode                                                                                                   |
| ------ | ---------------------------------------------------------------------------------------------------------------- |
| 400    | Field tidak sesuai schema, kelas pendaftaran tidak tersedia.                                                     |
| 401    | Login gagal atau endpoint memerlukan session yang tidak tersedia.                                                |
| 403    | Origin salah atau akses tidak sesuai peran.                                                       |
| 404    | Alamat API tidak memiliki handler yang sesuai.                                                                   |
| 409    | Email unik bentrok, revisi lama, atau ID pesan dipakai untuk pesan berbeda.                                      |
| 413    | Body melebihi batas 1 MB dari parser JSON pada `app.js`.                                                         |
| 429    | Terlalu banyak request ke `/api/auth`: pembatas di `routes/index.js` mengizinkan 40 request per 15 menit per IP. |
| 500    | Error internal tak dikenal; browser mendapat pesan umum.                                                         |
| 503    | Record sekolah belum tersedia karena database belum di-seed.                                                     |

`errorHandler(error, req, res, next)` memiliki empat parameter agar Express mengenalinya sebagai handler error. Error 5xx dicatat secara ringkas di terminal, sedangkan rincian internal/database tidak dikirim mentah ke browser.

## 13. Alur pengujian

[tests/api.test.js](../tests/api.test.js) melakukan pengujian integrasi: middleware, route, service, dan PostgreSQL benar-benar dijalankan, bukan diganti fungsi palsu.

1. Menetapkan environment tes sebelum mengimpor modul backend, supaya env/client tidak terlanjur memakai database lokal pengguna.
2. Helper scripts/lib/test-schema.mjs membuat schema acak tts_test_PID_RANDOM pada TEST_DATABASE_URL, atau DATABASE_URL jika variabel khusus tes tidak diisi.
3. Menerapkan migrasi pada schema tes, mengarahkan DATABASE_URL proses ke schema tersebut, lalu mengisi kelas dan record sekolah minimum.
4. Mengimpor `app.js`, membuka port acak, lalu mengirim request melalui helper `call()`.
5. Menyimpan cookie terpisah untuk setiap nama klien, sehingga akun siswa A, siswa B, dan guru tidak berbagi session.
6. Memeriksa status/body, pemisahan data, berbagi, konsultasi, konflik revisi, penghapusan, dan login/logout.
7. Menghentikan server, menutup Prisma, lalu menghapus hanya schema acak yang dibuat helper. Schema public dan tabel aplikasi tidak di-reset.

Jalankan dari root repo backend:

```powershell
npm.cmd test
```

Untuk pengujian browser, jalankan `npm.cmd run generate` lalu `npm.cmd run dev:e2e` di repo backend. Script ini memakai schema PostgreSQL tes sementara. Pada terminal lain jalankan `npm.cmd run test:ui` di repo frontend. Repo frontend hanya berkomunikasi melalui HTTP, tidak mengimpor file dari backend.

### Helper schema tes

Kata schema memiliki dua arti di sini: `schema.prisma` adalah satu file definisi model aplikasi; schema PostgreSQL seperti `public` atau `tts_test_*` adalah ruang nama penampung tabel di dalam database. Tes memakai file model/migrasi yang sama, tetapi menaruh tabelnya pada ruang nama PostgreSQL yang berbeda.

[scripts/lib/test-schema.mjs](../scripts/lib/test-schema.mjs) membaca URL koneksi, membentuk nama schema acak dari PID/random, menjalankan CREATE SCHEMA, lalu menerapkan migrasi dengan URL yang menunjuk schema itu. Helper mengembalikan databaseUrl dan cleanup(). Validasi nama tts_test_* dan penanda created membatasi DROP SCHEMA CASCADE hanya pada schema milik pemanggilan tersebut. Proses yang dihentikan paksa dapat meninggalkan schema tes; data aplikasi tetap berada pada schema awalnya.

Isi TEST_DATABASE_URL jika ingin memakai database PostgreSQL terpisah khusus tes. Jika tidak diisi, schema tes berada dalam database development yang sama. User koneksi tes perlu izin CREATE SCHEMA; proses tes ditolak saat NODE_ENV=production.

## 14. Ringkasan seluruh script backend

JSON tidak mendukung komentar, jadi penjelasan setiap script pada `package.json` disimpan di sini.

| Script backend | Alur                                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| `dev`          | `node --watch src/index.js`: menjalankan server lokal dan restart saat berkas yang dipantau berubah. |
| `build`        | Membuat Prisma Client PostgreSQL untuk deployment backend Vercel; tidak menjalankan migrasi.         |
| `dev:e2e`      | Membuat schema PostgreSQL tes terisolasi dan menjalankan API untuk tes browser frontend.             |
| `format`       | Merapikan kode/dokumentasi repo backend dengan Prettier.                                             |
| `start`        | `node src/index.js`: menjalankan server tanpa mode watch.                                            |
| `generate`     | Membuat Prisma Client PostgreSQL dari schema.prisma yang sama untuk semua lingkungan.                |
| `db:setup`     | `prepare-local.mjs` → generate → migrate deploy → seed.                                              |
| `db:migrate`   | Membuat/menerapkan migrasi baru pada development; gunakan argumen --name.                            |
| `db:deploy`    | Menjalankan migrasi PostgreSQL yang belum diterapkan pada database tujuan.                           |
| `db:seed`      | Menjalankan seed pada database yang sedang dikonfigurasi; Client harus sesuai provider.              |
| `db:studio`    | Membuka antarmuka Prisma untuk melihat/mengelola database lokal yang dipilih.                        |
| `test`         | Menjalankan file `tests/*.test.js` dengan test runner Node.js.                                       |

`migrations/migration_lock.toml` menandai provider riwayat migrasi sebagai PostgreSQL. `migrations/.../migration.sql` berisi pembuatan tabel, index, dan foreign key. Keduanya bagian dari pengelolaan struktur database, bukan file yang dipanggil route pada setiap request.

## 15. Menentukan file yang perlu dibuka saat bingung

| Yang ingin dicari                                | Mulai dari                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Kenapa koneksi/database PostgreSQL gagal?        | `scripts/prepare-local.mjs`, DATABASE_URL, server PostgreSQL, dan keberadaan database tujuan. |
| Kenapa server tidak membuka port?                | `src/index.js`, konfigurasi `PORT`, dan keluaran terminal.                                    |
| URL ini masuk ke file mana?                      | `app.js` → `routes/index.js` → route domain.                                                  |
| Kenapa request ditolak 401/403?                  | `middleware/security.js`, `middleware/session.js`, lalu middleware pada endpoint.             |
| Kenapa body ditolak 400?                         | Schema yang dipanggil pada route dan field yang disebut pesan error.                          |
| Siapa yang boleh melihat data ini?               | `state.service.js` untuk pembacaan, route/middleware/service terkait untuk penulisan.         |
| Di mana tabel diperbarui?                        | Cari fungsi service yang dipanggil route, lalu query `prisma.*` atau `tx.*`.                  |
| Kenapa perubahan ditolak 409?                    | Kondisi revision pada service, atau kolom unik/ID pesan yang bentrok.                         |
| Kenapa refleksi yang ditarik masih ada di pesan? | Bedakan `User.data.refl` dan salinan `Message.sharedText`.                                    |
| Kenapa alarm tidak berbunyi dari backend?        | Backend menyimpan data pengingat; pemeriksaan waktu/suara berada di fitur reminders frontend. |

Untuk latihan membaca, ikuti satu aksi sampai selesai: **login → GET state → simpan tujuan belajar → kirim pesan → guru membalas → ambil state lagi**. Setelah pola route → schema → service → Prisma dipahami, fitur backend lain mengikuti susunan yang sama.
