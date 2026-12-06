/** Pengelolaan lampiran oleh admin. Tidak membaca pesan, refleksi atau data belajar siswa. */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { lockSchool, assertRevision, audit } from '../utils/domain.js';

const select = {
  id: true,
  schoolId: true,
  revision: true,
  attachments: true,
  school: { select: { name: true } },
};
const result = (state) => ({
  schoolId: state.schoolId,
  schoolName: state.school.name,
  revision: state.revision,
  guideAttachments: state.attachments,
});

/** GET /admin/materials/:schoolId hanya mengembalikan materi sekolah yang dipilih. */
export async function materials(schoolId) {
  const state = await prisma.schoolState.findUnique({ where: { schoolId }, select });
  if (!state) throw httpError(404, 'Materi sekolah tidak ditemukan.');
  return result(state);
}

/** Revisi dan lock sama dengan PUT /school; hanya field attachments yang diperbarui. */
export function updateMaterials(user, schoolId, input) {
  return prisma.$transaction(async (tx) => {
    await lockSchool(tx, schoolId);
    const state = await tx.schoolState.findUnique({ where: { schoolId }, select });
    if (!state) throw httpError(404, 'Materi sekolah tidak ditemukan.');
    assertRevision(state.revision, input.revision);
    const saved = await tx.schoolState.update({
      where: { schoolId },
      data: { attachments: input.guideAttachments, revision: { increment: 1 } },
      select,
    });
    await audit(
      tx,
      user,
      'materials.update',
      'SchoolState',
      state.id,
      schoolId,
      'Lampiran materi diperbarui oleh admin; isi lampiran tidak dicatat pada audit.',
    );
    return result(saved);
  });
}
