/**
 * TUJUAN: Memastikan setup memakai URL PostgreSQL yang valid sebelum migrasi dan seed dijalankan.
 * DIPANGGIL DARI: package.json repo backend → script db:setup, dengan direktori kerja root repo ini.
 * TERHUBUNG KE: src/config/env.js → DATABASE_URL; tahap berikutnya prisma generate, migrate deploy, lalu seed.js.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import '../src/config/env.js';

// Parse tanpa mencetak connection string, karena URL memuat password database.
let url;
try {
  url = new URL(process.env.DATABASE_URL || '');
} catch {
  throw new Error('Isi DATABASE_URL PostgreSQL pada .env sebelum menjalankan db:setup.');
}
if (
  !['postgresql:', 'postgres:'].includes(url.protocol) ||
  !url.hostname ||
  url.pathname.length < 2
)
  throw new Error(
    'DATABASE_URL harus berupa postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public.',
  );
// Tidak membuat file database. PostgreSQL harus berjalan dan menerima kredensial koneksi.
// Prisma migrate deploy sesudah script ini menerapkan riwayat SQL, lalu seed.js mengisi data awal.
console.log('Konfigurasi PostgreSQL tersedia. Melanjutkan migrasi dan seed.');
