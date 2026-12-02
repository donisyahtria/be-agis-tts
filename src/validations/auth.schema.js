/**
 * TUJUAN: Bentuk input login dan pendaftaran, termasuk peran serta persetujuan.
 * DIPANGGIL DARI: auth.routes.js memanggil authInput.parse() atau registration.parse().
 * TERHUBUNG KE: common.schema.js menyediakan teks pendek; auth.service.js menerima hasil parse yang valid.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
import { short } from './common.schema.js';
// Schema login: normalisasi email ke huruf kecil, batasi panjang password, dan hanya izinkan dua peran.
const authInput = z.object({
  email: z
    .email()
    .max(200)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(6).max(128),
  role: z.enum(['siswa', 'guru']),
});
// extend() memakai seluruh aturan login lalu menambah kebutuhan pendaftaran.
// Kode undangan dan status kelas diperiksa service karena perlu konfigurasi atau database.
const registration = authInput.extend({
  name: short.min(2),
  cls: short.default(''),
  school: short.default(''),
  inviteCode: z.string().max(200).default(''),
  // Pendaftaran harus mengirim true. Nilai persetujuan ini divalidasi tetapi belum memiliki tabel audit persetujuan.
  consent: z.literal(true),
});
export { authInput, registration };
