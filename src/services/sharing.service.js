/** Hanya entri berizin. sourceUserIds adalah metadata server dan tidak dikirim ke browser guru. */
import { createHmac } from 'node:crypto';
// Kunci rahasia per akun tetap berada di server. ID berbagi tidak mengandung User.id dari daftar peserta.
const sharedId = (user, ref) =>
  'shared-' + createHmac('sha256', user.passwordHash).update(ref).digest('hex');
export function sharedEntries(users) {
  return users.flatMap((user) => {
    const from = `Tanpa nama (${user.cls})`;
    const entries = (user.data.notes || [])
      .filter((n) => n.share)
      .map((n) => ({
        id: sharedId(user, `note-${n.id}`),
        sourceRef: `${user.id}-${n.id}`,
        from,
        text: `${n.t}: ${n.b}`,
        sourceUserIds: [user.id],
      }));
    const response = user.responses?.find((r) => r.kind === 'reflection'),
      shared = response ? response.share : user.data.refl?.share;
    const text = response
      ? response.answers
          .map((a) => a.value)
          .filter(Boolean)
          .join(' • ')
      : (user.data.refl?.a || []).filter(Boolean).join(' • ');
    if (shared && text)
      entries.push({
        id: sharedId(user, 'reflection'),
        sourceRef: `${user.id}-reflection`,
        from,
        text,
        sourceUserIds: [user.id],
      });
    return entries;
  });
}
export const publicEntries = (entries) =>
  entries.map(({ sourceUserIds, sourceRef, ...entry }) => entry);
export async function schoolShared(tx, schoolId) {
  const [users, messages] = await Promise.all([
    tx.user.findMany({
      where: { schoolId, role: 'siswa', active: true },
      select: {
        id: true,
        passwordHash: true,
        cls: true,
        data: true,
        responses: { where: { kind: 'reflection' } },
      },
    }),
    tx.message.findMany({
      where: { schoolId, sharedText: { not: '' } },
      include: { student: { select: { name: true, cls: true } } },
    }),
  ]);
  return [
    ...sharedEntries(users),
    ...messages.map((m) => ({
      id: `message-${m.id}`,
      from: `${m.student.name} (${m.student.cls})`,
      text: m.sharedText,
      sourceUserIds: [m.studentId],
    })),
  ];
}
/** Tarik kutipan tertaut serta kutipan otomatis legacy yang cocok tepat; salinan manual tidak dapat diidentifikasi. */
export async function removeFollowCopies(tx, user, sourceIds = null) {
  const school = await tx.schoolState.findUnique({ where: { schoolId: user.schoolId } });
  if (!school) return;
  const entries = await schoolShared(tx, user.schoolId),
    removed = entries.filter(
      (e) =>
        e.sourceUserIds.includes(user.id) &&
        (!sourceIds || sourceIds.includes(e.sourceRef || e.id)),
    );
  const next = school.follow.filter((f) => {
    if (sourceIds && f.sourceRef && sourceIds.includes(f.sourceRef)) return false;
    if (f.sourceKey && removed.some((e) => e.id === f.sourceKey)) return false;
    if (!sourceIds && f.sourceUserIds?.includes(user.id)) return false;
    return !removed.some((e) => f.text === 'Tindak lanjut: ' + e.text.slice(0, 150));
  });
  if (next.length !== school.follow.length)
    await tx.schoolState.update({
      where: { schoolId: user.schoolId },
      data: { follow: next, revision: { increment: 1 } },
    });
}
