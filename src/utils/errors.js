/**
 * TUJUAN: Membuat objek Error yang juga membawa status HTTP.
 * DIPANGGIL DARI: Service dan middleware ketika aturan aplikasi tidak terpenuhi.
 * TERHUBUNG KE: middleware/error-handler.js membaca error.status untuk menentukan respons.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
/**
 * Beri status pada Error agar service/middleware tidak perlu mengatur respons HTTP sendiri.
 * Contoh: throw httpError(409, pesan) → error-handler.js → res.status(409).json({ error: pesan }).
 */
export const httpError = (status, message) =>
  Object.assign(new Error(message), {
    status,
  });
