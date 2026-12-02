/**
 * TUJUAN: Aturan pendaftaran dan pemeriksaan login; belum membuat cookie/session.
 * DIPANGGIL DARI: auth.routes.js setelah input lolos auth.schema.js.
 * TERHUBUNG KE: env, password.js, emptyStudent(), dan Prisma model User/Classroom. User dikembalikan ke route.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { emptyStudent } from '../validations/student.schema.js';
/**
 * Daftarkan akun setelah lolos skema registration.
 * @param {object} input - Data hasil parse: email/password/role/nama dan kelengkapan pendaftaran.
 * @returns {Promise<object>} Record User baru untuk auth.routes.js; route membuat session sesudahnya.
 * Gagal dengan 400/403 jika kelas atau undangan tidak sesuai; email ganda ditangani Prisma/error-handler.
 */
export async function registerUser(input) {
  // Guru harus mengetahui kode undangan; siswa harus memilih kelas yang dibuka.
  if (input.role === 'guru') {
    if (!env.teacherInviteCode || input.inviteCode !== env.teacherInviteCode)
      throw httpError(403, 'Kode undangan guru salah atau pendaftaran guru belum dibuka.');
    if (!input.school) throw httpError(400, 'Isi nama sekolah.');
  } else {
    const classroom = await prisma.classroom.findUnique({
      where: {
        name: input.cls,
      },
    });
    if (!classroom?.open) throw httpError(400, 'Kelas tidak tersedia atau pendaftaran ditutup.');
  }
  // Data awal disiapkan di server. Password asli tidak dimasukkan ke kolom database.
  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      cls: input.role === 'siswa' ? input.cls : '',
      school: input.school,
      passwordHash: await hashPassword(input.password),
      data: emptyStudent(),
    },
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
  });
  // Email tidak ditemukan tetap menjalankan scrypt memakai fallback, bukan langsung melewati pemeriksaan password.
  const fallbackHash = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
  const valid = await verifyPassword(input.password, user?.passwordHash || fallbackHash);
  if (!user || !valid || user.role !== input.role)
    throw httpError(401, 'Email atau kata sandi salah.');
  return user;
}
