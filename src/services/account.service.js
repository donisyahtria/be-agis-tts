/**
 * TUJUAN: Mengubah profil guru dan mencabut session perangkat lain jika password diganti.
 * DIPANGGIL DARI: PATCH /api/account pada account.routes.js.
 * TERHUBUNG KE: Prisma model User/Session dan password.js. Route menyaring hasilnya melalui publicUser().
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { hashPassword } from '../utils/password.js';
/**
 * Perbarui profil guru sendiri dan password opsional.
 * @param {string} userId - req.user.id dari middleware session.
 * @param {string} sessionHash - Hash session aktif yang dipertahankan saat password berubah.
 * @param {object} input - Nama, sekolah, dan password baru atau string kosong.
 * @returns {Promise<object>} User hasil update; account.routes.js menyaringnya dengan publicUser().
 */
export async function updateAccount(userId, sessionHash, input) {
  const user = await prisma.user.update({
    where: {
      id: userId,
    },
    data: {
      name: input.name,
      school: input.school,
      // Tambahkan passwordHash ke objek update hanya bila password baru diisi.
      ...(input.password
        ? {
            passwordHash: await hashPassword(input.password),
          }
        : {}),
    },
  });
  // Pertahankan session aktif yang dikenali middleware; cabut session akun ini pada perangkat lainnya.
  if (input.password)
    await prisma.session.deleteMany({
      where: {
        userId,
        tokenHash: {
          not: sessionHash,
        },
      },
    });
  return user;
}
