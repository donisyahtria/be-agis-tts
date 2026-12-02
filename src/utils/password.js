/**
 * TUJUAN: Membuat hash password dan memeriksa password login dengan scrypt.
 * DIPANGGIL DARI: auth.service.js, account.service.js, dan prisma/seed.js.
 * TERHUBUNG KE: node:crypto menyediakan salt, scrypt, dan perbandingan buffer; node:util mengubah callback menjadi Promise.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
// Fungsi scrypt bawaan menggunakan callback; promisify membuatnya dapat dipakai dengan await.
const scrypt = promisify(scryptCallback);
/**
 * Buat string salt:hash untuk kolom User.passwordHash.
 * @param {string} password - Password asli dari input tervalidasi atau seed demo.
 * @returns {Promise<string>} Salt acak dan hasil scrypt 64 byte, keduanya dalam bentuk heksadesimal.
 */
export async function hashPassword(password) {
  // Salt acak membuat password yang sama pada dua akun menghasilkan hash yang berbeda.
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}
/**
 * Hitung hash password percobaan dengan salt yang tersimpan, lalu bandingkan.
 * @param {string} password - Password yang dikirim saat login.
 * @param {string} stored - Nilai salt:hash dari User.passwordHash atau fallback login.
 * @returns {Promise<boolean>} true jika cocok; tidak mengembalikan password asli.
 */
export async function verifyPassword(password, stored) {
  // Hash tersimpan berbentuk salt:hash. Ambil salt lama dan hitung ulang hash dari password yang sedang dicoba.
  const [salt, encoded] = stored.split(':');
  const key = await scrypt(password, salt, 64);
  const expected = Buffer.from(encoded, 'hex');
  // timingSafeEqual memerlukan panjang buffer sama; perbandingan dilakukan setelah panjangnya cocok.
  return expected.length === key.length && timingSafeEqual(expected, key);
}
