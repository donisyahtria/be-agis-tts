/**
 * TUJUAN: Endpoint guru untuk menyimpan kelas dan konten bersama sekolah.
 * DIPANGGIL DARI: routes/index.js memasang router pada /api/school.
 * TERHUBUNG KE: signedIn/teacherOnly → school.schema.js → school.service.js → Prisma.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { Router } from 'express';
import { signedIn, teacherOnly } from '../middleware/session.js';
import { schoolUpdate } from '../validations/school.schema.js';
import { updateSchool } from '../services/school.service.js';
const router = Router();
// PUT /api/school → login + peran guru → validasi data sekolah → transaksi updateSchool().
// Body berisi revision, classes, content, follow, dan guruReminders.
// guideAttachments dari frontend lama hanya diterima bila identik; guru tidak boleh mengubahnya.
router.put('/', signedIn, teacherOnly, async (req, res) => {
  res.json(await updateSchool(req.user, schoolUpdate.parse(req.body)));
});
export default router;
