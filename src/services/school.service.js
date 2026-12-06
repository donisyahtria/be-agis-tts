/** PUT sekolah: transaksi terkunci, revisi JSON, kelas dengan identitas sekolah, sumber kutipan ditentukan server. */
import { prisma } from '../db/prisma.js';
import { isDeepStrictEqual } from 'node:util';
import { httpError } from '../utils/errors.js';
import { lockSchool, requireSchool, audit, assertRevision } from '../utils/domain.js';
import { schoolShared } from './sharing.service.js';
export function updateSchool(user, input) {
  return prisma.$transaction(async (tx) => {
    const schoolId = requireSchool(user);
    await lockSchool(tx, schoolId);
    const school = await tx.schoolState.findUnique({ where: { schoolId } });
    assertRevision(school.revision, input.revision);
    if (
      input.guideAttachments !== undefined &&
      !isDeepStrictEqual(input.guideAttachments, school.attachments)
    )
      throw httpError(403, 'Lampiran materi hanya dapat dikelola admin.');
    const entries = await schoolShared(tx, schoolId);
    const follow = input.follow.map((f) => {
      const old = school.follow.find((o) => o.id === f.id);
      if (old?.sourceKey && old.sourceKey !== f.sourceKey)
        throw httpError(400, 'Sumber tindak lanjut tidak boleh diganti.');
      if (f.sourceKey) {
        const source = entries.find((e) => e.id === f.sourceKey);
        // ID publik dapat berganti setelah reset password; relasi sumber internal tetap dipertahankan.
        if (!source && old?.sourceUserIds)
          return {
            ...f,
            sourceUserIds: old.sourceUserIds,
            ...(old.sourceRef ? { sourceRef: old.sourceRef } : {}),
          };
        if (!source) throw httpError(409, 'Sumber tidak lagi dibagikan. Perbarui data.');
        return {
          ...f,
          sourceUserIds: source.sourceUserIds,
          ...(source.sourceRef ? { sourceRef: source.sourceRef } : {}),
        };
      }
      const matches = entries.filter((e) => f.text === 'Tindak lanjut: ' + e.text.slice(0, 150));
      return {
        ...f,
        ...(old?.sourceUserIds
          ? { sourceUserIds: old.sourceUserIds }
          : matches.length
            ? { sourceUserIds: [...new Set(matches.flatMap((e) => e.sourceUserIds))] }
            : {}),
      };
    });
    await tx.schoolState.update({
      where: { schoolId },
      data: {
        content: input.content,
        follow,
        reminders: input.guruReminders,
        revision: { increment: 1 },
      },
    });
    for (const c of input.classes)
      await tx.classroom.upsert({
        where: { schoolId_name: { schoolId, name: c.n } },
        create: { schoolId, name: c.n, open: c.open },
        update: { open: c.open },
      });
    await audit(tx, user, 'school-content.update', 'SchoolState', school.id);
    return { revision: input.revision + 1 };
  });
}
