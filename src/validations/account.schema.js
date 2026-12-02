/**
 * TUJUAN: Bentuk perubahan nama, sekolah, dan password opsional guru.
 * DIPANGGIL DARI: account.routes.js menjalankan accountInput.parse(req.body).
 * TERHUBUNG KE: account.service.js menerima hasil valid; password kosong berarti password lama dipertahankan.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
import { short } from './common.schema.js';
// Password kosong berarti tidak mengganti password. Email/peran tidak termasuk field yang dapat diedit di endpoint ini.
const accountInput = z.object({
  name: short.min(2),
  school: short,
  password: z.union([z.literal(''), z.string().min(6).max(128)]).default(''),
});
export { accountInput };
