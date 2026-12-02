/**
 * TUJUAN: Endpoint guru untuk mengubah profil dan kata sandinya sendiri.
 * DIPANGGIL DARI: routes/index.js memasang router pada /api/account.
 * TERHUBUNG KE: account.schema.js → account.service.js; publicUser() menyaring objek akun sebelum dikirim.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { Router } from 'express';
import { signedIn, teacherOnly } from '../middleware/session.js';
import { accountInput } from '../validations/account.schema.js';
import { updateAccount } from '../services/account.service.js';
import { publicUser } from '../utils/user.js';
const router = Router();
// PATCH /api/account: guru mengubah akun miliknya sendiri, bukan akun yang dipilih melalui body.
router.patch('/', signedIn, teacherOnly, async (req, res) => {
  const user = await updateAccount(req.user.id, req.sessionHash, accountInput.parse(req.body));
  res.json({
    // Jangan mengirim objek User mentah: objek itu juga memiliki passwordHash dan data internal.
    user: publicUser(user),
  });
});
export default router;
