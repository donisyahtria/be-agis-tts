/**
 * TUJUAN: Endpoint untuk menyimpan atau mengosongkan data belajar siswa sendiri.
 * DIPANGGIL DARI: routes/index.js memasang router pada /api/student.
 * TERHUBUNG KE: signedIn/studentOnly memeriksa akses; student.schema.js memvalidasi body; student.service.js menyimpan data.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { Router } from 'express';
import { signedIn, studentOnly } from '../middleware/session.js';
import { studentUpdate } from '../validations/student.schema.js';
import { updateStudent, clearStudentData } from '../services/student.service.js';
const router = Router();
// Semua endpoint router ini memerlukan login, lalu peran siswa. req.user.id berasal dari session server.
router.use(signedIn, studentOnly);
// PUT /api/student: body { revision, data } → studentUpdate → updateStudent() → { revision: versiBaru }.
// ID pemilik diambil dari req.user, bukan dari body, sehingga siswa tidak bisa memilih akun lain.
router.put('/', async (req, res) => {
  res.json(await updateStudent(req.user.id, studentUpdate.parse(req.body)));
});
// DELETE /api/student/data: hapus pesan dan reset data belajar pemilik; akun login tetap ada.
router.delete('/data', async (req, res) => {
  await clearStudentData(req.user.id);
  res.json({
    ok: true,
  });
});
export default router;
