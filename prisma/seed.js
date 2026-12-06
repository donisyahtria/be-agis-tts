/**
 * TUJUAN: Mengisi kelas dan tips awal setelah tabel tersedia.
 * DIPANGGIL DARI: Script db:seed; db:setup menjalankannya setelah prisma migrate deploy.
 * TERHUBUNG KE: db/prisma.js menulis data; password.js dan emptyStudent() hanya diperlukan untuk akun demo opsional.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../src/db/prisma.js';
import { hashPassword } from '../src/utils/password.js';
import { ensureQuestions } from '../src/services/question-setup.js';
import { emptyStudent } from '../src/validations/student.schema.js';

// Tahap 1: buat kelas awal bila belum ada. update:{} menjaga pengaturan kelas yang sudah diubah guru.
for (const name of ['X-1', 'XI-2', 'XII-1']) {
  await prisma.classroom.upsert({
    where: { schoolId_name: { schoolId: 'school-default', name } },
    update: {},
    create: { name },
  });
}
// Tahap 2: buat record sekolah dan tips awal bila belum ada. Seed ulang tidak mengosongkan konten yang sudah tersimpan.
await prisma.schoolState.upsert({
  where: { id: 'school' },
  update: {},
  create: {
    content: [
      {
        id: 1,
        t: 'Mulai dari 10 menit',
        b: 'Pilih satu subbab atau dua soal. Langkah kecil membantu kamu memulai.',
        pub: true,
      },
      {
        id: 2,
        t: 'Siapkan tempat belajarmu',
        b: 'Rapikan meja, siapkan air minum, dan letakkan HP di luar jangkauan.',
        pub: true,
      },
      {
        id: 3,
        t: 'Beri ruang untuk istirahat',
        b: 'Coba 25 menit belajar dan 5 menit istirahat. Sesuaikan dengan kebutuhanmu.',
        pub: true,
      },
    ],
    follow: [],
    attachments: {},
    reminders: [],
  },
});
await prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT id FROM "School" WHERE id='school-default' FOR UPDATE`;
  await ensureQuestions(tx, 'school-default');
});
// Tahap 3 opsional: hanya flag ini yang memicu pembuatan akun demo; bagian kelas/tips selalu dijalankan.
if (process.env.SEED_DEMO === 'true') {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Akun demo tidak boleh dibuat di production.');
  for (const [role, name, password] of [
    ['siswa', 'Asyura', 'siswa123'],
    ['guru', 'Bu Guru BK', 'guru123'],
  ]) {
    const email = `${role}@timetostudy.id`;
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name,
        role,
        passwordHash: await hashPassword(password),
        cls: role === 'siswa' ? 'X-1' : '',
        school: 'Sekolah Demo',
        data: emptyStudent(),
      },
    });
  }
  console.log('Akun demo lokal: siswa@timetostudy.id / siswa123; guru@timetostudy.id / guru123');
}
console.log('Kelas dan tips awal siap.');
// Seed adalah proses sekali jalan, jadi koneksi ditutup sesudah selesai. Server HTTP memakai client selama proses hidup.
await prisma.$disconnect();
