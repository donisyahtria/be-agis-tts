/**
 * TUJUAN: Aturan pendaftaran dan pemeriksaan login; belum membuat cookie/session.
 * DIPANGGIL DARI: auth.routes.js setelah input lolos auth.schema.js.
 * TERHUBUNG KE: password.js, emptyStudent(), dan Prisma model User/Classroom. User dikembalikan ke route.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { emptyStudent } from '../validations/student.schema.js';
/**
 * Daftarkan siswa setelah lolos skema registration. Akun guru/admin dibuat melalui service pengelolaan pengguna.
 * @param {object} input - Data hasil parse: email/password/role/nama dan kelengkapan pendaftaran.
 * @returns {Promise<object>} Record User baru untuk auth.routes.js; route membuat session sesudahnya.
 * Gagal dengan 400/403 jika kelas tidak tersedia atau peran bukan siswa; email ganda ditangani Prisma/error-handler.
 */
export async function registerUser(input) {
  // Pertahanan tambahan jika service kelak dipanggil tanpa melalui validasi route publik.
  if (input.role !== 'siswa')
    throw httpError(
      403,
      'Pendaftaran mandiri hanya untuk siswa. Akun guru dan admin dibuat oleh admin.',
    );
  const passwordHash = await hashPassword(input.password);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "School" WHERE id=${input.schoolId} FOR UPDATE`;
    const school = await tx.school.findUnique({ where: { id: input.schoolId } });
    if (!school?.active) throw httpError(400, 'Sekolah tidak tersedia atau nonaktif.');
    const classroom = await tx.classroom.findUnique({
      where: { schoolId_name: { schoolId: school.id, name: input.cls } },
    });
    if (!classroom?.open) throw httpError(400, 'Kelas tidak tersedia atau pendaftaran ditutup.');
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        role: 'siswa',
        cls: input.cls,
        school: school.name,
        schoolId: school.id,
        passwordHash,
        data: emptyStudent(),
      },
      include: { schoolRecord: true },
    });
    await tx.consentRecord.create({
      data: {
        userId: user.id,
        purpose: 'registration',
        allowed: true,
        version: input.consentVersion,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        actorName: user.name,
        schoolId: school.id,
        action: 'user.register',
        entityType: 'User',
        entityId: user.id,
        summary: 'Pendaftaran dan persetujuan penggunaan aplikasi.',
      },
    });
    return user;
  });
}
/**
 * Cocokkan email, password, dan pilihan peran login.
 * @returns {Promise<object>} User yang cocok, atau melempar httpError(401).
 * Session belum dibuat di sini; auth.routes.js memanggil createSession() setelah fungsi ini berhasil.
 */
export async function loginUser(input) {
  const user = await prisma.user.findUnique({
    where: {
      email: input.email,
    },
    include: { schoolRecord: true },
  });
  // Email tidak ditemukan tetap menjalankan scrypt memakai fallback, bukan langsung melewati pemeriksaan password.
  const fallbackHash = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
  const valid = await verifyPassword(input.password, user?.passwordHash || fallbackHash);
  if (
    !user ||
    !valid ||
    user.role !== input.role ||
    !user.active ||
    (user.role !== 'admin' && !user.schoolRecord?.active)
  )
    throw httpError(401, 'Email atau kata sandi salah.');
  return user;
}
