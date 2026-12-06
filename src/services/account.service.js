/**
 * TUJUAN: Mengubah profil guru dan mencabut session perangkat lain jika password diganti.
 * DIPANGGIL DARI: PATCH /api/account pada account.routes.js.
 * TERHUBUNG KE: Prisma model User/Session dan password.js. Route menyaring hasilnya melalui publicUser().
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { audit, lockSchool } from '../utils/domain.js';
import { hashPassword } from '../utils/password.js';
/**
 * Perbarui profil guru sendiri dan password opsional.
 * @param {string} userId - req.user.id dari middleware session.
 * @param {string} sessionHash - Hash session aktif yang dipertahankan saat password berubah.
 * @param {object} input - Nama, sekolah, dan password baru atau string kosong.
 * @returns {Promise<object>} User hasil update; account.routes.js menyaringnya dengan publicUser().
 */
export async function updateAccount(userId, sessionHash, input) {
  const passwordHash = input.password ? await hashPassword(input.password) : undefined;
  return prisma.$transaction(async (tx) => {
    const previous = await tx.user.findUnique({ where: { id: userId } });
    await lockSchool(tx, previous.schoolId);
    // Keanggotaan sekolah hanya diubah admin; nilai school legacy tidak memindahkan akses data.
    const user = await tx.user.update({
      where: { id: userId },
      include: { schoolRecord: true },
      data: { name: input.name, ...(passwordHash ? { passwordHash } : {}) },
    });
    if (passwordHash)
      await tx.session.deleteMany({ where: { userId, tokenHash: { not: sessionHash } } });
    await audit(tx, user, 'account.update', 'User', user.id);
    return user;
  });
}
