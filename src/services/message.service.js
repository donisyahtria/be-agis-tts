/** Konsultasi: identitas session, lampiran eksplisit, retry hanya untuk payload yang identik. */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { audit, lockSchool, requireSchool } from '../utils/domain.js';
export function sendMessage(user, input) {
  return prisma.$transaction(async (tx) => {
    const schoolId = requireSchool(user);
    await lockSchool(tx, schoolId);
    const existing = await tx.message.findUnique({ where: { id: input.id } });
    if (existing) {
      if (
        existing.studentId !== user.id ||
        existing.topic !== input.topic ||
        existing.text !== input.text ||
        existing.shareReflection !== input.shareReflection
      )
        throw httpError(409, 'ID pesan telah digunakan untuk payload berbeda. Buat kiriman baru.');
      return { created: false };
    }
    const response = await tx.questionnaireResponse.findUnique({
      where: { userId_kind: { userId: user.id, kind: 'reflection' } },
    });
    const current = await tx.user.findUnique({ where: { id: user.id }, select: { data: true } });
    const sharedText = input.shareReflection
      ? (response ? response.answers.map((a) => a.value) : current.data.refl?.a || [])
          .filter(Boolean)
          .join(' • ')
      : '';
    await tx.message.create({
      data: {
        id: input.id,
        studentId: user.id,
        schoolId,
        topic: input.topic,
        text: input.text,
        shareReflection: input.shareReflection,
        sharedText,
      },
    });
    await tx.consentRecord.create({
      data: {
        userId: user.id,
        purpose: 'message.reflection-attachment',
        allowed: input.shareReflection,
        version: input.id,
      },
    });
    await audit(tx, user, 'message.create', 'Message', input.id);
    return { created: true };
  });
}
export async function updateMessage(user, messageId, input) {
  await prisma.$transaction(async (tx) => {
    await lockSchool(tx, requireSchool(user));
    const result = await tx.message.updateMany({
      where: { id: messageId, schoolId: user.schoolId, revision: input.revision },
      data: { reply: input.reply, status: input.status, revision: { increment: 1 } },
    });
    if (!result.count)
      throw httpError(409, 'Pesan tidak tersedia atau sudah diperbarui. Muat ulang kotak masuk.');
    await audit(tx, user, 'message.update', 'Message', messageId);
  });
}
