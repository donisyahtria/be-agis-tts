/**
 * TUJUAN: Menyimpan data belajar siswa dengan pemeriksaan revisi, atau mengosongkannya.
 * DIPANGGIL DARI: student.routes.js setelah akses siswa dan input diperiksa.
 * TERHUBUNG KE: Prisma model User/Message; emptyStudent() menyediakan bentuk data setelah penghapusan.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { audit, lockSchool } from '../utils/domain.js';
import { removeFollowCopies } from './sharing.service.js';
import { emptyStudent } from '../validations/student.schema.js';
/**
 * Simpan seluruh data belajar milik siswa jika revision masih sama.
 * @param {string} userId - Identitas pemilik dari session melalui student.routes.js.
 * @param {object} input - { revision, data } yang sudah divalidasi.
 * @returns {Promise<{revision: number}>} Versi baru yang disimpan frontend untuk perubahan berikutnya.
 */
export async function updateStudent(userId, input) {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    await lockSchool(tx, user.schoolId);
    const removed = (user.data.notes || [])
      .filter((n) => n.share && !input.data.notes.some((x) => x.id === n.id && x.share))
      .map((n) => `${userId}-${n.id}`);
    if (user.data.refl?.share && !input.data.refl?.share) removed.push(`${userId}-reflection`);
    if (removed.length) await removeFollowCopies(tx, user, removed);
    const result = await tx.user.updateMany({
      where: { id: userId, revision: input.revision },
      data: { data: input.data, revision: { increment: 1 } },
    });
    if (!result.count)
      throw httpError(409, 'Data berubah di perangkat lain. Perbarui data sebelum mengedit.');
  });
  return {
    revision: input.revision + 1,
  };
}
/**
 * Hapus pesan konsultasi siswa dan ganti User.data dengan emptyStudent().
 * Akun User serta session tetap ada; revision dinaikkan supaya tab lama tidak menulis diam-diam.
 */
export async function clearStudentData(userId) {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    await lockSchool(tx, user.schoolId);
    await removeFollowCopies(tx, user);
    for (const model of [
      'message',
      'questionnaireResponse',
      'dailyGoal',
      'dailyEvaluation',
      'scheduleBlock',
    ])
      await tx[model].deleteMany({
        where: { [model === 'message' ? 'studentId' : 'userId']: userId },
      });
    await tx.appointment.deleteMany({ where: { studentId: userId } });
    await tx.user.update({
      where: { id: userId },
      data: { data: emptyStudent(), revision: { increment: 1 } },
    });
    await tx.consentRecord.create({
      data: { userId, purpose: 'learning-data.deleted', allowed: false, version: '2026-12-03' },
    });
    await audit(
      tx,
      user,
      'student-data.delete',
      'User',
      userId,
      user.schoolId,
      'Data belajar dan konsultasi dihapus; akun dan audit metadata dipertahankan.',
    );
  });
}
