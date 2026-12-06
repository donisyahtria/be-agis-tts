/**
 * TUJUAN: Bentuk input login dan pendaftaran, termasuk peran serta persetujuan.
 * DIPANGGIL DARI: auth.routes.js memanggil authInput.parse() atau registration.parse().
 * TERHUBUNG KE: common.schema.js menyediakan teks pendek; auth.service.js menerima hasil parse yang valid.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
import { short } from './common.schema.js';
// Login mengenali tiga peran. Hanya siswa boleh mendaftar publik; guru/admin dibuat lewat pengelolaan pengguna oleh admin.
const authInput = z.object({
  email: z
    .email()
    .max(200)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(6).max(128),
  role: z.enum(['siswa', 'guru', 'admin']),
});
// extend() memakai seluruh aturan login lalu menambah kebutuhan pendaftaran.
// Status sekolah dan kelas diperiksa service karena membutuhkan database.
const registration = authInput.extend({
  role: z.literal('siswa'),
  schoolId: z.string().max(100).default('school-default'),
  consentVersion: z.string().min(1).max(100).default('legacy-registration'),
  name: short.min(2),
  cls: short.default(''),
  school: short.default(''),
  // Pendaftaran harus mengirim true; service mencatat waktu server dan versi pada ConsentRecord.
  consent: z.literal(true),
});
export { authInput, registration };
