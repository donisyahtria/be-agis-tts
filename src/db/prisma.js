/**
 * TUJUAN: Menyediakan satu objek Prisma Client untuk query database dalam proses ini.
 * DIPANGGIL DARI: Seluruh service yang membaca/menulis data, seed.js, dan integration test.
 * TERHUBUNG KE: config/env.js memuat DATABASE_URL; @prisma/client dihasilkan dari skema pada backend/prisma/.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
// Import untuk efek samping: pastikan DATABASE_URL tersedia sebelum Prisma Client dibuat.
import '../config/env.js';
import { PrismaClient } from '@prisma/client';
// Gunakan client yang sudah ada dalam proses ini jika tersedia; service tidak perlu membuat client masing-masing.
export const prisma = globalThis.__ttsPrisma || new PrismaClient();
// Saat pengembangan/reload modul, simpan referensinya pada global proses agar dapat dipakai ulang.
// Ini bukan koneksi global untuk seluruh server atau seluruh instance function Vercel.
if (process.env.NODE_ENV !== 'production') globalThis.__ttsPrisma = prisma;
