/**
 * TUJUAN: Merangkai parser JSON, pemeriksaan request, session, route, dan penanganan error.
 * DIPANGGIL DARI: index.js saat lokal, api/index.js saat deploy, dan tests/api.test.js saat pengujian.
 * TERHUBUNG KE: middleware/* memeriksa request; routes/index.js memilih endpoint. File ini tidak membuka port.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import express from 'express';
import { apiSecurity } from './middleware/security.js';
import { attachSession } from './middleware/session.js';
import { errorHandler } from './middleware/error-handler.js';
import apiRoutes from './routes/index.js';
// Objek app dipakai bersama oleh server lokal, pengujian, dan adapter Vercel.
const app = express();
// Menghilangkan header yang menyebut framework dari respons API.
app.disable('x-powered-by');
// Di Vercel, request melewati proxy. Pengaturan ini membantu Express membaca alamat klien dari proxy.
if (process.env.VERCEL) app.set('trust proxy', 1);
// Tahap 1: ubah body JSON menjadi req.body. Payload di atas 1 MB ditolak oleh parser.
app.use(
  express.json({
    limit: '1mb',
  }),
);
// Tahap 2–4: cek Origin/header → kenali session → pilih endpoint pada routes/index.js.
app.use('/api', apiSecurity, attachSession, apiRoutes);
// Jika belum ada route yang mengirim respons, kembalikan 404 untuk alamat /api yang tidak dikenal.
app.use('/api', (req, res) =>
  res.status(404).json({
    error: 'API tidak ditemukan.',
    messageEn: 'API endpoint not found.',
  }),
);
// Error dari parser, middleware, validasi, atau service berakhir di sini; urutannya harus setelah route.
app.use(errorHandler);
export default app;
