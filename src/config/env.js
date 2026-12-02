/**
 * TUJUAN: Memuat konfigurasi backend dari environment dan .env milik repo backend.
 * DIPANGGIL DARI: db/prisma.js, index.js, middleware/security.js, service autentikasi/session, dan prepare-local.mjs.
 * TERHUBUNG KE: dotenv membaca .env; objek env menjadi konfigurasi bersama. DATABASE_URL dibaca Prisma dari process.env.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
// Path dihitung dari lokasi file ini, sehingga tetap menuju .env milik repo backend meski direktori terminal berbeda.
// dotenv tidak menimpa environment yang sudah ada, misalnya nilai dari Vercel atau pengujian.
loadEnv({
  path: fileURLToPath(new URL('../../.env', import.meta.url)),
});
// Nilai yang dipakai beberapa modul dikumpulkan di sini; jangan mengirim objek konfigurasi ini ke browser.
export const env = {
  // index.js memakai port ini untuk server lokal; nilai cadangan adalah 3001.
  port: Number(process.env.PORT || 3001),
  // session.service.js memakai flag ini untuk mengaktifkan cookie Secure saat produksi.
  production: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
  // security.js membandingkan Origin request penulisan dengan alamat frontend ini secara persis.
  appOrigin:
    process.env.APP_ORIGIN ||
    (process.env.NODE_ENV !== 'production' ? 'http://localhost:5173' : ''),
  // auth.service.js memerlukan kode ini untuk pendaftaran guru; string kosong menutup pendaftaran guru.
  teacherInviteCode: process.env.TEACHER_INVITE_CODE || '',
};
