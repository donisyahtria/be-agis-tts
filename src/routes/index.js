/**
 * TUJUAN: Daftar utama endpoint API; awalan /api sudah dipasang oleh app.js.
 * DIPANGGIL DARI: app.js setelah apiSecurity dan attachSession selesai.
 * TERHUBUNG KE: Route domain menangani URL masing-masing; GET /state langsung memakai state.service.js.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import authRoutes from './auth.routes.js';
import studentRoutes from './student.routes.js';
import schoolRoutes from './school.routes.js';
import messageRoutes from './message.routes.js';
import accountRoutes from './account.routes.js';
import extendedRoutes from './extended.routes.js';
import { getApplicationState } from '../services/state.service.js';
const router = Router();
// GET /api/health: tanda bahwa aplikasi HTTP merespons; endpoint ini tidak menguji koneksi database.
router.get('/health', (req, res) =>
  res.json({
    ok: true,
  }),
);
// GET /api/state: middleware sudah memasang req.user bila session valid. Service menyaring respons sesuai peran.
router.get('/state', async (req, res) => res.json(await getApplicationState(req.user)));
// Gabungkan /api + /auth + path dalam auth.routes.js. Contoh akhirnya: POST /api/auth/login.
// Batas 40 request per 15 menit berlaku pada router autentikasi per instance proses ini.
router.use(
  '/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.',
      messageEn: 'Too many attempts. Please try again in 15 minutes.',
    },
  }),
  authRoutes,
);
// Router berikut mendapat awalan sesuai domain; pemeriksaan peran dilakukan di masing-masing router.
router.use(extendedRoutes);
router.use('/student', studentRoutes);
router.use('/school', schoolRoutes);
router.use('/messages', messageRoutes);
router.use('/account', accountRoutes);
export default router;
