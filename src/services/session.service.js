/**
 * TUJUAN: Membuat, mencari, dan mencabut session login yang disimpan di database.
 * DIPANGGIL DARI: auth.routes.js untuk login/logout; middleware/session.js untuk mengenali request berikutnya.
 * TERHUBUNG KE: Prisma model Session/User dan config/env.js. Token asli dikirim lewat cookie; database menyimpan hash token.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
export const sessionCookieName = 'tts_session';
// HttpOnly membatasi akses JavaScript browser; SameSite mengatur pengiriman lintas situs.
// Secure diaktifkan pada produksi sehingga cookie hanya dikirim melalui HTTPS.
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.production,
  path: '/',
};
// Browser menyimpan token asli; pencarian tabel Session memakai SHA-256 dari token tersebut.
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
/**
 * Ubah cookie request menjadi identitas login, tanpa membuat session baru.
 * @param {string|undefined} cookieHeader - Header Cookie dari middleware attachSession().
 * @returns {Promise<object|null>} Session beserta User jika valid dan belum kedaluwarsa; selain itu null.
 */
export async function findSession(cookieHeader) {
  const token = cookieHeader
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${sessionCookieName}=`))
    ?.slice(sessionCookieName.length + 1);
  // Cookie tidak ada atau formatnya bukan token buatan aplikasi: perlakukan request sebagai pengunjung.
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await prisma.session.findUnique({
    where: {
      tokenHash: hashToken(token),
    },
    include: {
      user: { include: { schoolRecord: true } },
    },
  });
  // Record yang ditemukan belum tentu masih berlaku; cek waktu kedaluwarsanya sebelum memberi identitas pengguna.
  return session?.expiresAt > new Date() &&
    session.user.active &&
    (session.user.role === 'admin' || session.user.schoolRecord?.active)
    ? session
    : null;
}
/**
 * Buat token acak dan record Session selama tujuh hari.
 * @param {string} userId - Primary key User hasil autentikasi.
 * @returns {Promise<{token: string, expiresAt: Date}>} Token asli untuk cookie di auth.routes.js.
 * Hanya hash token disimpan di database; token asli tidak perlu disimpan sebagai kolom.
 */
export async function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  // Durasi login adalah tujuh hari. Perhitungan ini tidak memperpanjang session setiap kali halaman dibuka.
  const expiresAt = new Date(Date.now() + 7 * 86400000);
  // Bersihkan record session yang sudah lewat sebelum menambah session baru.
  await prisma.session.deleteMany({
    where: {
      expiresAt: {
        lt: new Date(),
      },
    },
  });
  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt,
    },
  });
  return {
    token,
    expiresAt,
  };
}
/**
 * Cabut session yang sedang logout berdasarkan hash dari middleware.
 * Jika pengunjung tidak mempunyai sessionHash, tidak ada record yang perlu dihapus.
 */
export async function deleteSession(tokenHash) {
  if (tokenHash)
    await prisma.session.deleteMany({
      where: {
        tokenHash,
      },
    });
}
