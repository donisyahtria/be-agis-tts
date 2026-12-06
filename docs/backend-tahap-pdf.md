# Backend tahap kelengkapan proposal

Implementasi 3 Desember 2026 menghubungkan halaman frontend tiga peran ke Express, Prisma, dan PostgreSQL. Frontend dan backend tetap dua repo mandiri. Dokumen audit sebelumnya adalah snapshot sebelum tahap ini, bukan status API terbaru.

**Penyesuaian 6 Desember 2026:** lampiran panduan dikelola admin melalui `GET/PUT /admin/materials/:schoolId` → `materials.schema.js` → `materials.service.js` → `SchoolState.attachments`. Revisi dan lock sekolah sama dengan penyimpanan guru. API guru tidak menulis lampiran dan menolak perubahan dari klien lama dengan 403; salinan identik tetap kompatibel. Admin hanya membaca metadata materi dari endpoint ini, bukan isi konsultasi/refleksi. Data lama tetap digunakan tanpa migrasi. Pengujian backend kini 12 tes lulus; satu alur browser nyata yang mencakup materi admin dan pembaca guru/siswa juga lulus.

## Mulai membaca kode

1. `src/index.js` membuka port; `src/app.js` memasang parser, pemeriksaan Origin, session, route, lalu error handler.
2. `src/middleware/session.js` mencari cookie melalui `session.service.js`. Setiap request memeriksa akun aktif dan sekolah aktif. Admin global tidak harus memiliki sekolah.
3. `src/routes/index.js` memasang route lama dan `extended.routes.js`. Route baru memeriksa peran, memvalidasi body/query melalui `extended.schema.js`, lalu memanggil service domain.
4. Service menentukan pemilik dan sekolah dari session. ID pada body tidak dapat mengganti pemilik. Query Prisma dan transaksi berada pada service; bentuk tabel berada pada `prisma/schema.prisma`.
5. Frontend menerima JSON atau XLSX. Error validasi menjadi 400, belum login 401, peran tidak sesuai 403, resource tidak ditemukan 404, dan versi/benturan 409.

```mermaid
flowchart TD
  Browser[Frontend Vite] --> Origin[Pemeriksaan Origin dan parser JSON]
  Origin --> Session[Session: akun dan sekolah aktif]
  Session --> Route[Route: peran dan validasi Zod]
  Route --> Service[Service: sekolah, pemilik, revision, aturan fitur]
  Service --> Transaction[Transaksi PostgreSQL melalui Prisma]
  Transaction --> Audit[Audit metadata tanpa isi sensitif]
  Transaction --> JSON[JSON terfilter atau XLSX]
  JSON --> Browser
```

## Peta fitur dan hubungan kodenya

| Fitur / peran | Route | Service | Model utama |
| --- | --- | --- | --- |
| Login siswa, guru, admin | `/auth/login` | `auth.service.js`, `session.service.js` | User, Session, School |
| Pendaftaran mandiri siswa | `/auth/register` | `auth.service.js` | User, Classroom, ConsentRecord, AuditLog |
| Pilihan sekolah publik | `/public/schools` | query terbatas pada route | School, Classroom |
| Data awal berdasarkan peran | `/state` | `state.service.js`, `sharing.service.js` | SchoolState, Classroom, User, Message |
| Admin kelola sekolah/pengguna | `/admin/schools`, `/admin/users` | `admin.service.js` | School, User, SchoolState, Session |
| Statistik/laporan/audit | `/admin/summary`, `/admin/reports`, `/admin/audit` | `admin.service.js`, `utils/xlsx.js` | Message, QuestionnaireResponse, AuditLog |
| Catatan pemeriksaan produk | `/admin/product-checks` | transaksi pada route | ProductCheck, AuditLog |
| Guru mengelola pertanyaan | `/teacher/questions` | `questions.service.js`, `question-setup.js` | Question, QuestionSet, QuestionnaireVersion |
| Siswa menjawab pertanyaan | `/questionnaires`, `/student/questionnaires/:kind` | `questions.service.js` | QuestionnaireResponse, ConsentRecord |
| Rekap kelas guru | `/teacher/needs` | `questions.service.js` | QuestionnaireResponse, QuestionSet |
| Target/evaluasi/blok waktu siswa | `/student/learning`, `/student/goals`, `/student/evaluations`, `/student/schedule-blocks` | `learning.service.js` | DailyGoal, DailyEvaluation, ScheduleBlock |
| Janji BK siswa dan guru terkait | `/appointments` | `appointments.service.js` | Appointment, User, School |
| Konsultasi dan balasan | `/messages` | `message.service.js` | Message, ConsentRecord, AuditLog |
| Kelas, konten, tindak lanjut guru | `/school` | `school.service.js`, `sharing.service.js` | SchoolState, Classroom |
| Data belajar format lama | `/student` | `student.service.js` | User.data |
| Izin dan hapus data siswa | `/student/privacy`, `/student/data` | `student.service.js`, `sharing.service.js` | ConsentRecord dan resource milik siswa |

`utils/domain.js` menyatukan pemeriksaan revisi, kunci transaksi sekolah, audit, periode laporan, dan konversi zona waktu. Komentar pada file menjelaskan pemanggil dan tujuan aturannya.

## Alur utama

Admin masuk dengan akun dari `npm.cmd run admin:create`, membuat sekolah dan akun guru. Guru menambah kelas melalui Kelola Kelas. Setelah kelas tersedia, siswa dapat mendaftar ke kelas terbuka, atau admin membuatkan akunnya. Admin tidak memperoleh isi catatan, jawaban individu, atau teks konsultasi melalui endpoint admin.

Siswa membuka pertanyaan aktif sekolahnya. Server mengirim ID pertanyaan, versi instrumen, serta revisi respons. Penyimpanan memeriksa semua ID dan jenis nilai, lalu menyimpan snapshot teks pertanyaan bersama jawaban. Guru mengedit soal akan menghasilkan versi instrumen baru dan arsip definisi. Jawaban versi lama ditampilkan terpisah dengan teks pertanyaan aslinya dan tidak otomatis mengisi soal yang berubah; agregat memakai versi aktif yang sama. Respons yang disimpan adalah respons terkini per jenis, bukan arsip setiap pengiriman.

`share` mengizinkan isi refleksi dibaca guru. `allowAggregate` adalah izin terpisah. Rekap hanya menghitung respons habit berizin, pengguna aktif di sekolah tersebut, snapshot kelas, versi aktif, dan waktu pembaruan dalam periode. Minimum lima responden berlaku untuk kelompok dan setiap pertanyaan; kelompok kecil tidak menampilkan jumlah persis. Persentase adalah proporsi nilai 1–2 dari jawaban sah pada pertanyaan itu. Ini ringkasan eksploratif, bukan skor diagnosis atau instrumen yang sudah divalidasi ahli.

Siswa atau guru mengajukan janji dengan peserta aktif dari sekolah sama. Status awal `pending`; hanya guru peserta dapat mengonfirmasi atau menyelesaikan. Perubahan tanggal, jam, topik, atau tautan mengembalikan status `pending`. Pembatalan/penyelesaian menutup janji. Pengajuan dan perubahan harus di masa depan dan tidak bentrok dengan janji aktif peserta dalam slot 30 menit. Zona waktu mengikuti sekolah (WIB/WITA/WIT); tautan hanya URL pertemuan, bukan layanan video terintegrasi.

## Revisi dan transaksi

- Jawaban memakai `version` instrumen dan `revision` respons. Respons baru menggunakan revisi 0. Penyimpanan menaikkan revisi; versi atau revisi lama mendapat 409.
- Target/blok baru memiliki revisi 0. PATCH menyertakan `revision`. DELETE menyertakan `?revision=N`. Evaluasi baru menggunakan revisi 0, kemudian hasil revisi 1 dan seterusnya.
- Janji dan data JSON lama tetap memakai revisi masing-masing. Konflik perlu dimuat ulang sebelum menyimpan kembali.
- Kunci baris sekolah menserialkan perubahan bersama, pertanyaan, jadwal dan penghapusan. Pengubahan hak admin memakai advisory lock terpisah; menonaktifkan/menurunkan peran sendiri ditolak.
- Perubahan status, password, peran, atau sekolah akun melalui admin mencabut session. Pemindahan peran/sekolah akun yang masih memiliki data belajar/konsultasi ditolak agar tidak memindahkan data privat tanpa prosedur khusus.
- ID pesan yang diulang harus cocok pemilik, topik, isi dan pilihan lampiran. Retry tidak mengambil snapshot refleksi baru; perubahan payload dengan ID sama ditolak 409.

## Makna statistik dan laporan

Semua filter tanggal ringkasan/laporan/audit memakai hari WIB, termasuk batas awal dan akhir. Default tujuh hari terakhir; maksimum rentang 366 hari. Janji tetap memakai zona sekolah masing-masing. Jumlah akun adalah akun aktif pada sekolah terpilih; jumlah sekolah adalah sekolah aktif. Sekolah nonaktif tetap dapat dipilih pada laporan historis.

`newRequests` menghitung konsultasi berstatus Baru yang dibuat dalam periode. Laporan mengelompokkan konsultasi berdasarkan sekolah dan status terkini, memakai tanggal pembuatan pesan. `sharedReflections` menghitung respons refleksi berversi yang saat ini dibagikan dan diperbarui dalam periode; refleksi legacy tidak memiliki waktu izin yang dapat diandalkan sehingga tidak direkayasa sebagai respons baru.

Grafik menghitung event audit `message.create/update` dan `appointment.create/update` dalam periode, sejak audit ini tersedia. Event sebelum migrasi tidak dibuat-buat. `urgentRequests` adalah `null` karena belum ada klasifikasi urgensi resmi; UI menampilkan tanda kosong dan penjelasan. Tidak ada analisis otomatis atas isi pesan.

XLSX adalah paket ZIP OpenXML asli, dengan teks sebagai inline string agar nama sekolah tidak menjadi formula spreadsheet. Isinya jumlah layanan, tanpa isi pesan atau jawaban. Audit menyimpan pelaku, sekolah, aksi, jenis/ID entitas, waktu, dan ringkasan tetap; body sensitif dan password tidak dicatat.

## Data lama dan cakupan privasi

Migrasi `20261203000000_complete_pdf` tidak mereset database. Seluruh data instalasi lama masuk `Sekolah Awal` (`school-default`), karena sebelumnya belum ada pemisahan sekolah yang nyata. Teks sekolah pada profil lama tidak otomatis dipakai untuk memisahkan data. Nama sekolah awal dapat diubah admin. Kelas bernama sama dapat berada di sekolah berbeda.

Pertanyaan awal mengikuti enam butir habit dan tiga refleksi yang telah dipakai aplikasi. Jawaban legacy hanya ditampilkan sebagai isian awal pada versi pertama, tanpa membuat izin agregasi atau timestamp persetujuan palsu. Riwayat persetujuan baru dicatat ketika tindakan benar-benar dilakukan.

Hapus data siswa mengosongkan JSON belajar, jawaban berversi, target, evaluasi, blok jadwal, semua pesan beserta lampirannya, janji sebagai siswa, serta tindak lanjut otomatis yang sumbernya tertaut atau cocok format legacy. Akun, session, metadata audit dan riwayat izin tetap ada. Menarik berbagi refleksi utama menarik kutipan otomatis refleksi tersebut; lampiran yang disetujui terpisah pada pesan tetap ada sampai pesan/data dihapus.

Kutipan manual yang ditulis ulang guru, salinan legacy yang sumbernya tidak dapat dikenali, dan salinan di luar aplikasi tidak bisa ditarik otomatis. Karena itu `privacyCascade` tetap false dan halaman Privasi menjelaskan cakupan sebenarnya. ID publik refleksi/catatan tidak memuat ID akun; relasi pemilik dan sumber hanya disimpan di server. ID sumber tindak lanjut diverifikasi server terhadap entri yang tersedia pada sekolah guru; browser tidak boleh menetapkan pemilik sumber sendiri.

## Menjalankan dan menguji

```powershell
# Terminal backend
npm.cmd run db:setup
npm.cmd run admin:create  # ADMIN_EMAIL / ADMIN_PASSWORD dari .env, jangan dicommit
npm.cmd run dev

# Terminal frontend (repo terpisah)
npm.cmd run dev
```

Pengujian backend memakai schema PostgreSQL acak `tts_test_*`, menerapkan migrasi sebenarnya, menjalankan HTTP, lalu membersihkan hanya schema tersebut. Tidak mereset tabel aplikasi. Tes browser nyata memakai backend `npm.cmd run dev:e2e`; script membuat schema terisolasi dan akun admin uji, bukan menggunakan akun admin lokal pengguna.

```powershell
# Backend
npm.cmd test
npm.cmd run dev:e2e
# Frontend, terminal lain
npm.cmd run test:ui
npm.cmd test
npm.cmd run test:frontend  # antarmuka dengan transport tiruan, bukan bukti integrasi
npm.cmd run build
```

Jika port frontend standar dipakai aplikasi, set `$env:E2E_FRONTEND_PORT='5175'` pada kedua terminal tes. Hentikan server tes setelah selesai agar schema uji dibersihkan. Pada terminal Windows otomatis, ketik `stop` lalu Enter untuk memberi script kesempatan membersihkan schema.

Pekerjaan penelitian pada PDF tetap memerlukan pelaksanaan nyata: validasi ahli, uji siswa, materi multimedia/lampiran yang disetujui, dan penetapan instrumen. Checklist admin mencatat hasil pemeriksaan manual; ia tidak menghasilkan bukti penelitian secara otomatis. Alarm perangkat masih memerlukan izin dan tab aktif. Deployment produksi belum dilakukan pada tahap ini.

## Hasil verifikasi tahap ini

- 10 skenario integrasi HTTP/PostgreSQL lulus: tiga peran, dua sekolah/kelas sama, izin, versi, konflik, janji termasuk lintas tengah malam, XLSX, penghapusan, sekolah nonaktif, dan admin terakhir.
- 2 perjalanan browser nyata lulus: perjalanan siswa-guru dan integrasi admin-sekolah-akun-belajar-janji-pertanyaan-laporan.
- 5 tes unit frontend dan build produksi lulus. Sembilan skenario antarmuka terisolasi juga selesai dengan status lulus per skenario.
- Migrasi lokal sudah diterapkan setelah backup PostgreSQL. Fingerprint akun/password/data belajar dan pesan lama tidak berubah; admin awal ditambahkan sesudah pemeriksaan. Backup lokal disimpan di `.tools/backups/` backend dan diabaikan Git.

## Penyelesaian lanjutan 4 Desember 2026

Pesan error kini menyertakan messageEn untuk mode Inggris. Script production:check/production:prepare memakai .env.production terpisah dan guard sebelum migrasi. Total backend 11 tes lulus; hasil terbaru, 54 kebutuhan, 38 skenario manual, materi dan formulir berada pada repo frontend di docs/status-kebutuhan.md serta docs/pengujian/. Tujuh diagram telah menggantikan versi empat halaman. Draft formulir dan angka rekap eksploratif tidak menggantikan persetujuan metodologi atau hasil penelitian nyata.
