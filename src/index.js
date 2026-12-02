/**
 * TUJUAN: Titik masuk server HTTP lokal: membuka port agar request bisa diterima.
 * DIPANGGIL DARI: Script dev/start pada package.json repo backend.
 * TERHUBUNG KE: config/env.js menyediakan port; app.js menyediakan aplikasi Express yang siap menerima request.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { env } from './config/env.js';
import app from './app.js';
// app.listen() adalah tahap yang membuka port. Import app.js sendiri belum membuka koneksi HTTP.
app.listen(env.port, '127.0.0.1', () => {
  console.log(`API Time to Study: http://127.0.0.1:${env.port}`);
});
