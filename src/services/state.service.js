/** GET /state membentuk kerangka frontend; semua data guru dibatasi sekolah session. Admin tidak membaca isi privat. */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { publicUser } from '../utils/user.js';
import { DEFAULT_SCHOOL } from '../utils/domain.js';
import { sharedEntries, publicEntries, schoolShared } from './sharing.service.js';
export async function getApplicationState(user) {
  const schoolId = user?.schoolId || DEFAULT_SCHOOL,
    isTeacher = user?.role === 'guru';
  const empty = {
    classes: [],
    content: [],
    guideAttachments: {},
    adminUnlocked: false,
    users: [],
    gurus: [],
    students: {},
    inbox: [],
    shared: [],
    follow: [],
    guruReminders: [],
  };
  const capabilities = {
    multiSchool: true,
    questionnairesV2: true,
    learningV2: true,
    appointments: true,
    privacyV2: true,
    privacyCascade: false,
  };
  if (user?.role === 'admin')
    return {
      user: publicUser(user),
      db: empty,
      revision: user.revision,
      schoolRevision: null,
      capabilities,
    };
  const [classes, school] = await Promise.all([
    prisma.classroom.findMany({
      where: { schoolId, school: { active: true } },
      orderBy: { name: 'asc' },
    }),
    prisma.schoolState.findUnique({
      where: { schoolId },
      include: { school: { select: { active: true } } },
    }),
  ]);
  if (!school) throw httpError(503, 'Database belum disiapkan. Jalankan npm run db:setup.');
  if (!user && !school.school.active)
    return { user: null, db: empty, revision: 0, schoolRevision: null, capabilities };
  const db = {
    ...empty,
    classes: classes.map((c) => ({ n: c.name, open: c.open, siswa: 0 })),
    content: isTeacher ? school.content : school.content.filter((t) => t.pub),
    guideAttachments: school.attachments,
    adminUnlocked: false,
    gurus: isTeacher ? [publicUser(user)] : [],
    follow: isTeacher ? school.follow.map(({ sourceUserIds, sourceRef, ...f }) => f) : [],
    guruReminders: isTeacher ? school.reminders : [],
  };
  if (isTeacher) {
    const [groups, messages, shared] = await Promise.all([
      prisma.user.groupBy({
        by: ['cls'],
        where: { schoolId, role: 'siswa', active: true },
        _count: true,
      }),
      prisma.message.findMany({
        where: { schoolId, OR: [{ recipientId: null }, { recipientId: user.id }] },
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { name: true, cls: true } },
          recipient: { select: { name: true } },
        },
      }),
      schoolShared(prisma, schoolId),
    ]);
    db.classes.forEach((c) => (c.siswa = groups.find((g) => g.cls === c.n)?._count || 0));
    db.inbox = messages.map((m) => ({
      id: m.id,
      from: `${m.student.name} (${m.student.cls})`,
      topic: m.topic,
      recipientName: m.recipient?.name || '',
      text: m.text,
      status: m.status,
      reply: m.reply,
      revision: m.revision,
    }));
    db.shared = publicEntries(shared);
  } else if (user?.role === 'siswa') {
    const [messages, responses, counselors] = await Promise.all([
      prisma.message.findMany({
        where: { schoolId, studentId: user.id },
        orderBy: { createdAt: 'desc' },
        include: { recipient: { select: { name: true } } },
      }),
      prisma.questionnaireResponse.findMany({ where: { userId: user.id, kind: 'reflection' } }),
      prisma.user.findMany({
        where: { schoolId, role: 'guru', active: true },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    db.gurus = counselors;
    db.students[user.email] = {
      ...user.data,
      outbox: messages.map((m) => ({
        id: m.id,
        topic: m.topic,
        recipientName: m.recipient?.name || '',
        text: m.text,
        reply: m.reply,
      })),
    };
    db.shared = publicEntries(sharedEntries([{ ...user, responses }]));
  }
  return {
    user: user ? publicUser(user) : null,
    db,
    revision: user?.revision ?? 0,
    schoolRevision: isTeacher ? school.revision : null,
    capabilities,
  };
}
