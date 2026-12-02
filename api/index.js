/**
 * TUJUAN: Adapter function Vercel pada repo backend yang berdiri sendiri.
 * DIPANGGIL DARI: vercel.json merutekan /api/* ke function ini.
 * TERHUBUNG KE: src/app.js mengekspor Express tanpa membuka port lokal.
 * Panduan: docs/alur-backend.md dan docs/deploy.md.
 */
export { default } from '../src/app.js';
