/**
 * TUJUAN: Mengubah error validasi, database, dan aturan aplikasi menjadi respons JSON.
 * DIPANGGIL DARI: Express meneruskan error ke sini; app.js memasangnya setelah route dan respons 404.
 * TERHUBUNG KE: ZodError menjadi 400, konflik email menjadi 409, dan httpError() membawa status yang ditentukan service.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { ZodError } from 'zod';
import { englishError } from '../utils/error-messages.js';
/**
 * Handler error Express memiliki empat parameter agar dikenali sebagai jalur error.
 * Error dari async route diteruskan oleh Express 5; middleware juga dapat memanggil next(error).
 * Akhiri request dengan status dan { error: pesan }, lalu frontend menampilkannya.
 */
export function errorHandler(error, req, res, next) {
  // Zod menandai field yang salah. Respons 400 membantu frontend menjelaskan input yang perlu diperbaiki.
  if (error instanceof ZodError)
    return res.status(400).json({
      error: `Data tidak valid: ${error.issues[0].path.join('.')} — ${error.issues[0].message}`,
      messageEn: `Please check your input${error.issues[0].path.length ? ': ' + error.issues[0].path.join('.') : '.'}`,
    });
  // Kode Prisma P2002 berarti nilai melanggar kolom unik, misalnya email yang sudah terdaftar.
  if (error.code === 'P2002')
    return res.status(409).json({
      error: 'Email atau nama sudah terdaftar.',
      messageEn: englishError('Email atau nama sudah terdaftar.', 409),
    });
  // httpError() membawa status 4xx tertentu; error tak dikenal dianggap 500.
  const status = error.status || 500;
  if (status >= 500) console.error('API gagal:', error.code || error.name);
  // Untuk 5xx, kirim pesan umum agar rincian database/internal tidak ikut tampil di browser.
  res.status(status).json({
    messageEn: englishError(error.message, status),
    error:
      status >= 500
        ? 'Server atau database belum tersedia. Periksa konfigurasi atau coba lagi.'
        : error.message,
  });
}
