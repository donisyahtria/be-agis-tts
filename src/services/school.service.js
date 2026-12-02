/**
 * TUJUAN: Menyimpan konten sekolah dan kelas sebagai satu transaksi.
 * DIPANGGIL DARI: PUT /api/school dari school.routes.js setelah akses guru dan skema input diperiksa.
 * TERHUBUNG KE: Prisma model SchoolState/Classroom; revision mencegah pembaruan lama menimpa data yang lebih baru.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
/**
 * Simpan record sekolah dan upsert kelas dalam satu transaksi database.
 * @param {object} input - Payload hasil schoolUpdate.parse() dari route guru.
 * @returns {Promise<{revision: number}>} Revisi SchoolState setelah perubahan berhasil.
 * Jika revisi tidak cocok, transaksi melempar 409 sebelum perubahan kelas dilanjutkan.
 */
export async function updateSchool(input) {
  // tx adalah client transaksi. Semua query melalui tx di bawah ini ikut dibatalkan jika salah satu gagal.
  await prisma.$transaction(async (tx) => {
    const result = await tx.schoolState.updateMany({
      where: {
        // Aplikasi ini memakai satu record bersama untuk satu sekolah/instalasi.
        id: 'school',
        revision: input.revision,
      },
      data: {
        content: input.content,
        follow: input.follow,
        // Nama field API guideAttachments dipetakan ke kolom attachments; bukan dua salinan data.
        attachments: input.guideAttachments,
        reminders: input.guruReminders,
        revision: {
          increment: 1,
        },
      },
    });
    if (!result.count)
      throw httpError(
        409,
        'Data sekolah berubah di tab atau perangkat lain. Muat ulang sebelum mengedit lagi.',
      );
    // Kelas yang sudah ada dipertahankan agar akun siswa tetap memiliki rujukan nama kelasnya.
    // upsert memperbarui kelas yang ada atau membuat kelas baru. Daftar input tidak menghapus kelas lain.
    for (const classroom of input.classes)
      await tx.classroom.upsert({
        where: {
          name: classroom.n,
        },
        update: {
          open: classroom.open,
        },
        create: {
          name: classroom.n,
          open: classroom.open,
        },
      });
  });
  return {
    revision: input.revision + 1,
  };
}
