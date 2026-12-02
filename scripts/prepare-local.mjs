/**
 * TUJUAN: Menyiapkan file SQLite sebelum Prisma membuat tabel.
 * DIPANGGIL DARI: package.json repo backend → script db:setup, dengan direktori kerja root repo ini.
 * TERHUBUNG KE: src/config/env.js → DATABASE_URL; tahap berikutnya prisma generate, db push, lalu seed.js.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import '../src/config/env.js';
import { existsSync, closeSync, openSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

// DATABASE_URL berasal dari config/env.js. Contoh lokal: file:./dev.db.
const url = process.env.DATABASE_URL;
// Mencegah perintah setup lokal dijalankan dengan URL PostgreSQL; deploy memakai migrasi tersendiri.
if (!url?.startsWith('file:'))
  throw new Error('db:setup hanya untuk SQLite lokal. Untuk Neon gunakan db:deploy.');
// slice(5) membuang awalan "file:". resolve() menjadikannya path absolut di direktori prisma/.
// npm menjalankan script ini dari root repo backend, sehingga contoh tadi menjadi prisma/dev.db.
const file = resolve('prisma', url.slice(5));
// Pastikan folder penampung ada. recursive mengizinkan folder sudah tersedia.
mkdirSync(dirname(file), { recursive: true });
// Engine SQLite di Windows memerlukan file sudah tersedia sebelum db push.
// Hanya buat file jika belum ada. Mode wx gagal bila file sudah ada; isi database lama tidak dikosongkan.
// openSync mengembalikan file descriptor, lalu closeSync langsung menutupnya. Tabel dibuat oleh prisma db push sesudah script ini.
if (!existsSync(file)) closeSync(openSync(file, 'wx'));
