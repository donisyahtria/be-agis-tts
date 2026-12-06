/**
 * TUJUAN: Mengenali pengguna dari cookie dan menyediakan pemeriksaan akses per peran.
 * DIPANGGIL DARI: app.js memanggil attachSession; route memanggil signedIn, teacherOnly, atau studentOnly.
 * TERHUBUNG KE: session.service.js mencari session; hasilnya dipasang pada req.user dan req.sessionHash.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { findSession } from '../services/session.service.js';
import { httpError } from '../utils/errors.js';
/**
 * Baca cookie melalui findSession(), lalu tambahkan identitas ke request bila masih berlaku.
 * Cookie hilang/tidak valid/kedaluwarsa tetap boleh menuju route publik sebagai pengunjung.
 * next() melanjutkan request; next(error) menuju error-handler.js.
 */
export async function attachSession(req, res, next) {
  try {
    const session = await findSession(req.headers.cookie);
    if (session) {
      // Properti ini tersedia bagi middleware peran dan route setelah next() dijalankan.
      req.user = session.user;
      // Dipakai saat logout dan saat perubahan password mencabut session perangkat lain.
      req.sessionHash = session.tokenHash;
    }
    next();
  } catch (error) {
    next(error);
  }
}
/**
 * Pemeriksaan pertama pada endpoint terlindungi: req.user harus tersedia.
 * Session tidak valid menghasilkan 401. Middleware ini belum membatasi peran.
 */
export function signedIn(req, res, next) {
  next(req.user ? undefined : httpError(401, 'Silakan masuk kembali.'));
}
/**
 * Pemeriksaan peran setelah signedIn: hanya role guru yang diteruskan.
 * User login dengan peran siswa mendapat 403.
 */
export function teacherOnly(req, res, next) {
  next(req.user?.role === 'guru' ? undefined : httpError(403, 'Fitur ini hanya untuk guru BK.'));
}
/**
 * Pemeriksaan peran setelah signedIn: hanya role siswa yang diteruskan.
 * User login dengan peran guru mendapat 403.
 */
export function studentOnly(req, res, next) {
  next(req.user?.role === 'siswa' ? undefined : httpError(403, 'Fitur ini hanya untuk siswa.'));
}
/** Admin adalah peran tersendiri; guru tidak memperoleh akses administrasi lintas sekolah. */
export function adminOnly(req, res, next) {
  next(req.user?.role === 'admin' ? undefined : httpError(403, 'Fitur ini hanya untuk admin.'));
}
