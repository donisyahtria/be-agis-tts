/** Resource belajar selalu dibatasi userId dari session. Revision menolak penyimpanan dari tab lama. */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { audit, assertRevision, lockSchool, requireSchool } from '../utils/domain.js';

export async function learning(user) {
  const where = { userId: user.id };
  const [goals, evaluations, scheduleBlocks] = await Promise.all([
    prisma.dailyGoal.findMany({ where, orderBy: { date: 'desc' } }),
    prisma.dailyEvaluation.findMany({ where, orderBy: { date: 'desc' } }),
    prisma.scheduleBlock.findMany({ where, orderBy: [{ day: 'asc' }, { start: 'asc' }] }),
  ]);
  return { goals, evaluations, scheduleBlocks };
}
export function changeLearning(user, model, id, input, remove = false) {
  return prisma.$transaction(async (tx) => {
    await lockSchool(tx, requireSchool(user));
    const previous = id ? await tx[model].findFirst({ where: { id, userId: user.id } }) : null;
    if (id && !previous) throw httpError(404, 'Item tidak ditemukan.');
    const { revision, ...fields } = input;
    if (id) assertRevision(previous.revision, revision);
    if (
      model === 'scheduleBlock' &&
      !remove &&
      { ...previous, ...fields }.start >= { ...previous, ...fields }.end
    )
      throw httpError(400, 'Jam selesai harus setelah jam mulai.');
    if (!id && (await tx[model].count({ where: { userId: user.id } })) >= 500)
      throw httpError(400, 'Batas 500 item tercapai. Hapus item yang tidak diperlukan.');
    const result = remove
      ? await tx[model].delete({ where: { id } })
      : id
        ? await tx[model].update({ where: { id }, data: { ...fields, revision: { increment: 1 } } })
        : await tx[model].create({ data: { ...fields, userId: user.id } });
    await audit(
      tx,
      user,
      `learning.${remove ? 'delete' : id ? 'update' : 'create'}`,
      model,
      result.id,
    );
    return remove ? { ok: true } : result;
  });
}
export function saveEvaluation(user, date, input) {
  return prisma.$transaction(async (tx) => {
    await lockSchool(tx, requireSchool(user));
    const where = { userId_date: { userId: user.id, date } },
      old = await tx.dailyEvaluation.findUnique({ where });
    assertRevision(old?.revision ?? 0, input.revision);
    const { revision, ...fields } = input;
    const result = await tx.dailyEvaluation.upsert({
      where,
      create: { ...fields, userId: user.id, date },
      update: { ...fields, revision: { increment: 1 } },
    });
    await audit(tx, user, 'evaluation.save', 'DailyEvaluation', result.id);
    return result;
  });
}
