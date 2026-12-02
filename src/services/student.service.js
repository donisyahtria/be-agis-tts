/**
 * TUJUAN: Menyimpan data belajar siswa dengan pemeriksaan revisi, atau mengosongkannya.
 * DIPANGGIL DARI: student.routes.js setelah akses siswa dan input diperiksa.
 * TERHUBUNG KE: Prisma model User/Message; emptyStudent() menyediakan bentuk data setelah penghapusan.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { emptyStudent } from '../validations/student.schema.js';
/**
 * Simpan seluruh data belajar milik siswa jika revision masih sama.
 * @param {string} userId - Identitas pemilik dari session melalui student.routes.js.
 * @param {object} input - { revision, data } yang sudah divalidasi.
 * @returns {Promise<{revision: number}>} Versi baru yang disimpan frontend untuk perubahan berikutnya.
 */
export async function updateStudent(userId, input) {
  // updateMany memungkinkan kondisi id DAN revision. count=0 berarti data tak lagi berada pada versi yang dikirim.
  const result = await prisma.user.updateMany({
    where: {
      id: userId,
      revision: input.revision,
    },
    data: {
      data: input.data,
      revision: {
        increment: 1,
      },
    },
  });
  // Kembalikan 409 agar browser meminta data terbaru, bukan menimpa perubahan dari tab/perangkat lain.
  if (!result.count)
    throw httpError(
      409,
      'Data berubah di tab atau perangkat lain. Salin perubahanmu lalu muat ulang.',
    );
  return {
    revision: input.revision + 1,
  };
}
/**
 * Hapus pesan konsultasi siswa dan ganti User.data dengan emptyStudent().
 * Akun User serta session tetap ada; revision dinaikkan supaya tab lama tidak menulis diam-diam.
 */
export async function clearStudentData(userId) {
  // Kedua operasi satu transaksi: pesan hilang dan data belajar kosong bersama, atau keduanya dibatalkan.
  await prisma.$transaction([
    prisma.message.deleteMany({
      where: {
        studentId: userId,
      },
    }),
    prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        data: emptyStudent(),
        revision: {
          increment: 1,
        },
      },
    }),
  ]);
}
