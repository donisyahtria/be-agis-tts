/**
 * TUJUAN: Memasang header respons dan memeriksa Origin pada request yang mengubah data.
 * DIPANGGIL DARI: app.js, sebelum attachSession dan semua route /api.
 * TERHUBUNG KE: config/env.js menyediakan APP_ORIGIN; httpError() meneruskan penolakan ke error-handler.js.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { env } from '../config/env.js';
import { httpError } from '../utils/errors.js';
/**
 * Periksa asal request sebelum route boleh menulis data.
 * @param {object} req - Origin dibaca dari header request, bukan dari body.
 * @param {object} res - Header keamanan/no-store dipasang pada respons.
 * @param {Function} next - Lanjutkan request atau teruskan httpError(403).
 */
export function apiSecurity(req, res, next) {
  // Respons data akun tidak boleh disimpan sebagai cache bersama; browser juga tidak menebak tipe konten.
  res.set({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  });
  // Request yang mengubah data harus berasal dari frontend yang dikonfigurasi. Ini bukan pengganti cek session/peran.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (!env.appOrigin || req.get('origin') !== env.appOrigin)
      return next(httpError(403, 'Asal permintaan tidak diizinkan. Periksa APP_ORIGIN.'));
  }
  next();
}
