/** Bootstrap admin tanpa pendaftaran publik. Password hanya dibaca dari environment, tidak dicetak/log audit. */
import { prisma } from '../src/db/prisma.js';
import { hashPassword } from '../src/utils/password.js';
import { emptyStudent } from '../src/validations/student.schema.js';
import { lockAdmins, audit } from '../src/utils/domain.js';
import { userCreate } from '../src/validations/extended.schema.js';
try {
  const input = userCreate.parse({
    name: process.env.ADMIN_NAME || 'Admin Time to Study',
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    role: 'admin',
  });
  const passwordHash = await hashPassword(input.password);
  await prisma.$transaction(async (tx) => {
    await lockAdmins(tx);
    const old = await tx.user.findUnique({ where: { email: input.email } });
    if (old) {
      if (old.role !== 'admin' || !old.active)
        throw new Error('Email sudah digunakan akun lain/nonaktif. Gunakan email admin berbeda.');
      console.log('Admin aktif sudah tersedia. Password tidak diubah.');
      return;
    }
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'admin',
        schoolId: null,
        data: emptyStudent(),
      },
    });
    await audit(
      tx,
      user,
      'admin.bootstrap',
      'User',
      user.id,
      null,
      'Admin awal dibuat melalui script lokal terkendali.',
    );
    console.log(
      'Admin awal berhasil dibuat. Gunakan ADMIN_EMAIL dan ADMIN_PASSWORD dari environment.',
    );
  });
} catch (error) {
  // Zod tidak mencetak nilai input agar password tidak bocor pada log terminal.
  console.error(
    error.name === 'ZodError'
      ? 'Isi ADMIN_EMAIL dan ADMIN_PASSWORD (minimal 6 karakter) pada environment/.env.'
      : error.message,
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
