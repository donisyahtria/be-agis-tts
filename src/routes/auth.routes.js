/**
 * TUJUAN: Menerima pendaftaran, login, dan logout, kemudian mengatur cookie pada respons.
 * DIPANGGIL DARI: routes/index.js memasang router ini pada /api/auth beserta pembatasan frekuensi.
 * TERHUBUNG KE: auth.schema.js memeriksa body; auth.service.js mengurus akun; session.service.js mengurus session.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { Router } from 'express';
import { authInput, registration } from '../validations/auth.schema.js';
import { registerUser, loginUser } from '../services/auth.service.js';
import {
  createSession,
  deleteSession,
  sessionCookieName,
  sessionCookieOptions,
} from '../services/session.service.js';
import { publicUser } from '../utils/user.js';
const router = Router();
/**
 * Menyelesaikan login/pendaftaran yang sudah dinyatakan valid oleh service.
 * @param {object} user - Record User hasil registerUser() atau loginUser().
 * @param {object} res - Respons Express untuk memasang cookie dan mengirim profil publik.
 * @param {number} status - 201 saat daftar, 200 saat login.
 * Menghubungkan auth.service.js dengan session.service.js; passwordHash tidak ikut ke browser.
 */
async function respondWithSession(user, res, status = 200) {
  const session = await createSession(user.id);
  res.cookie(sessionCookieName, session.token, {
    ...sessionCookieOptions,
    expires: session.expiresAt,
  });
  res.status(status).json({
    user: publicUser(user),
  });
}
// POST /api/auth/register → validasi body → buat User → buat Session/cookie → respons 201.
// parse() melempar ZodError jika input tidak valid; Express meneruskannya ke error-handler.js.
// Pendaftaran ini hanya untuk siswa. Guru/admin dibuat melalui /api/admin/users oleh admin.
router.post('/register', async (req, res) => {
  const user = await registerUser(registration.parse(req.body));
  await respondWithSession(user, res, 201);
});
// POST /api/auth/login → validasi → periksa password/peran → buat Session/cookie → respons 200.
router.post('/login', async (req, res) => {
  const user = await loginUser(authInput.parse(req.body));
  await respondWithSession(user, res);
});
// POST /api/auth/logout → hapus session aktif bila ada → minta browser menghapus cookie → respons 200.
router.post('/logout', async (req, res) => {
  await deleteSession(req.sessionHash);
  res.clearCookie(sessionCookieName, sessionCookieOptions).json({
    ok: true,
  });
});
export default router;
