/**
 * TUJUAN: Titik masuk server HTTP lokal/Railway: membuka port agar request bisa diterima.
 * DIPANGGIL DARI: Script dev/start pada package.json repo backend.
 * TERHUBUNG KE: config/env.js menyediakan port; app.js menyediakan aplikasi Express yang siap menerima request.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { env } from './config/env.js';
import app from './app.js';
// app.listen() adalah tahap yang membuka port. Import app.js sendiri belum membuka koneksi HTTP.
// Railway meneruskan trafik ke interface jaringan container, sehingga produksi harus memakai 0.0.0.0.
// Pengembangan lokal tetap memakai loopback; env.port membaca PORT yang disediakan Railway.
const host = env.production ? '0.0.0.0' : '127.0.0.1';
const server = app.listen(env.port, host, () => {
  console.log(`API Time to Study: http://${host}:${server.address().port}`);
});
