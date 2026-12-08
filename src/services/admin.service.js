/** Administrasi lintas sekolah. Respons hanya metadata akun/aktivitas; data belajar dan isi konsultasi tetap privat. */
import { isDeepStrictEqual } from 'node:util';
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';
import { emptyStudent } from '../validations/student.schema.js';
import { audit, lockAdmins, lockSchool, period, calendarDate } from '../utils/domain.js';
import { ensureQuestions } from './question-setup.js';

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  schoolId: true,
  cls: true,
  nip: true,
  active: true,
  schoolRecord: { select: { name: true } },
};
// Setiap sekolah baru langsung mendapat tingkat kelas umum SMA; tidak perlu input manual ke tabel Classroom.
const DEFAULT_CLASS_LEVELS = ['X', 'XI', 'XII'];
const safeUser = ({ schoolRecord, ...u }) => ({ ...u, schoolName: schoolRecord?.name || '' });
const scope = (q) => (q.schoolId ? { schoolId: q.schoolId } : {});
export async function adminSchools() {
  const schools = await prisma.school.findMany({
    include: { _count: { select: { users: true } } },
    orderBy: { name: 'asc' },
  });
  const counts = await prisma.user.groupBy({ by: ['schoolId', 'role'], _count: true });
  return schools.map(({ _count, ...s }) => ({
    ...s,
    students: counts.find((c) => c.schoolId === s.id && c.role === 'siswa')?._count || 0,
    teachers: counts.find((c) => c.schoolId === s.id && c.role === 'guru')?._count || 0,
  }));
}
export function changeSchool(user, id, input) {
  return prisma.$transaction(async (tx) => {
    if (id) {
      await lockSchool(tx, id);
      if (!(await tx.school.findUnique({ where: { id } })))
        throw httpError(404, 'Sekolah tidak ditemukan.');
    }
    const result = id
      ? await tx.school.update({ where: { id }, data: input })
      : await tx.school.create({ data: input });
    if (!id) {
      await tx.classroom.createMany({
        data: DEFAULT_CLASS_LEVELS.map((name) => ({ schoolId: result.id, name, open: true })),
        skipDuplicates: true,
      });
      await tx.schoolState.create({
        data: {
          id: result.id,
          schoolId: result.id,
          content: [],
          follow: [],
          attachments: {},
          reminders: [],
        },
      });
      await ensureQuestions(tx, result.id);
    }
    if (input.active === false)
      await tx.session.deleteMany({
        where: { user: { schoolId: result.id, role: { not: 'admin' } } },
      });
    await audit(tx, user, id ? 'school.update' : 'school.create', 'School', result.id, result.id);
    return result;
  });
}
export async function adminUsers(query) {
  const where = {
    ...scope(query),
    ...(query.role ? { role: query.role } : {}),
    ...(query.status ? { active: query.status === 'active' } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: userSelect,
      skip: (query.page - 1) * 25,
      take: 25,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    }),
    prisma.user.count({ where }),
  ]);
  return { items: items.map(safeUser), total, page: query.page, limit: 25 };
}
async function hasOwnedData(tx, u) {
  if (!isDeepStrictEqual(u.data, emptyStudent())) return true;
  const counts = await Promise.all([
    tx.message.count({ where: { studentId: u.id } }),
    tx.questionnaireResponse.count({ where: { userId: u.id } }),
    tx.dailyGoal.count({ where: { userId: u.id } }),
    tx.dailyEvaluation.count({ where: { userId: u.id } }),
    tx.scheduleBlock.count({ where: { userId: u.id } }),
    tx.appointment.count({ where: { OR: [{ studentId: u.id }, { teacherId: u.id }] } }),
  ]);
  return counts.some(Boolean);
}
export async function changeUser(actor, id, input) {
  const passwordHash = input.password ? await hashPassword(input.password) : undefined;
  return prisma.$transaction(async (tx) => {
    await lockAdmins(tx);
    const previous = id ? await tx.user.findUnique({ where: { id } }) : null;
    if (id && !previous) throw httpError(404, 'Pengguna tidak ditemukan.');
    const next = { ...previous, ...input };
    if (id === actor.id && (next.active === false || next.role !== 'admin'))
      throw httpError(400, 'Admin tidak boleh menonaktifkan atau menurunkan perannya sendiri.');
    if (
      previous?.role === 'admin' &&
      previous.active &&
      (next.role !== 'admin' || next.active === false) &&
      (await tx.user.count({ where: { role: 'admin', active: true } })) <= 1
    )
      throw httpError(409, 'Minimal satu admin aktif harus dipertahankan.');
    next.schoolId = next.role === 'admin' ? null : next.schoolId;
    if (next.role !== 'admin') {
      if (!next.schoolId) throw httpError(400, 'Pilih sekolah pengguna.');
      const school = await tx.school.findUnique({ where: { id: next.schoolId } });
      if (!school?.active) throw httpError(400, 'Sekolah tidak tersedia atau nonaktif.');
      next.school = school.name;
      if (
        next.role === 'siswa' &&
        !(await tx.classroom.findUnique({
          where: { schoolId_name: { schoolId: next.schoolId, name: next.cls } },
        }))
      )
        throw httpError(
          400,
          'Kelas belum tersedia. Guru sekolah harus menambahkan kelas terlebih dahulu.',
        );
    }
    if (
      previous &&
      (previous.role !== next.role || previous.schoolId !== next.schoolId) &&
      (await hasOwnedData(tx, previous))
    )
      throw httpError(
        409,
        'Akun memiliki data belajar/konsultasi. Pindah sekolah atau peran memerlukan pemindahan data khusus; buat akun terpisah.',
      );
    const data = {
      name: next.name,
      email: next.email,
      role: next.role,
      schoolId: next.schoolId,
      school: next.school || '',
      cls: next.role === 'siswa' ? next.cls : '',
      nip: next.role === 'guru' ? next.nip || '' : '',
      ...(next.active !== undefined ? { active: next.active } : {}),
      ...(passwordHash ? { passwordHash } : {}),
    };
    const result = id
      ? await tx.user.update({ where: { id }, data, select: userSelect })
      : await tx.user.create({
          data: { ...data, passwordHash, data: emptyStudent() },
          select: userSelect,
        });
    if (
      previous &&
      (passwordHash ||
        previous.role !== next.role ||
        previous.schoolId !== next.schoolId ||
        previous.active !== next.active)
    )
      await tx.session.deleteMany({ where: { userId: id } });
    await audit(
      tx,
      actor,
      id ? 'user.update' : 'user.create',
      'User',
      result.id,
      result.schoolId,
      'Metadata akun diperbarui; isi data pribadi tidak dicatat.',
    );
    return safeUser(result);
  });
}
export async function reports(query) {
  const p = period(query),
    schools = await prisma.school.findMany({
      where: query.schoolId ? { id: query.schoolId } : {},
      orderBy: { name: 'asc' },
    });
  const grouped = await prisma.message.groupBy({
    by: ['schoolId', 'status'],
    where: { ...scope(query), createdAt: { gte: p.gte, lt: p.lt } },
    _count: true,
  });
  return schools.map((s) => {
    const count = (status) =>
      grouped
        .filter((g) => g.schoolId === s.id && (!status || g.status === status))
        .reduce((n, g) => n + g._count, 0);
    return {
      schoolName: s.name,
      total: count(),
      new: count('Baru'),
      processing: count('Diproses'),
      completed: count('Selesai'),
    };
  });
}
export async function summary(query) {
  const p = period(query),
    where = scope(query),
    time = { gte: p.gte, lt: p.lt };
  const [schools, students, teachers, newRequests, sharedReflections, statuses, events] =
    await Promise.all([
      prisma.school.count({
        where: { ...(query.schoolId ? { id: query.schoolId } : {}), active: true },
      }),
      prisma.user.count({ where: { ...where, role: 'siswa', active: true } }),
      prisma.user.count({ where: { ...where, role: 'guru', active: true } }),
      prisma.message.count({ where: { ...where, status: 'Baru', createdAt: time } }),
      prisma.questionnaireResponse.count({
        where: {
          ...where,
          kind: 'reflection',
          share: true,
          updatedAt: time,
          user: { active: true },
        },
      }),
      prisma.message.groupBy({
        by: ['status'],
        where: { ...where, createdAt: time },
        _count: true,
      }),
      prisma.auditLog.findMany({
        where: {
          ...where,
          createdAt: time,
          action: {
            in: ['message.create', 'message.update', 'appointment.create', 'appointment.update'],
          },
        },
        select: { createdAt: true },
      }),
    ]);
  const activity = [];
  for (
    let d = new Date(p.from + 'T12:00:00Z');
    d.toISOString().slice(0, 10) <= p.to;
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const date = d.toISOString().slice(0, 10);
    activity.push({ date, count: events.filter((e) => calendarDate(e.createdAt) === date).length });
  }
  return {
    metrics: { schools, students, teachers, newRequests, urgentRequests: null, sharedReflections },
    activity,
    requestsByStatus: ['Baru', 'Diproses', 'Selesai'].map((label) => ({
      label,
      count: statuses.find((s) => s.status === label)?._count || 0,
    })),
    period: { from: p.from, to: p.to, timezone: 'Asia/Jakarta' },
  };
}
export async function auditList(query) {
  const p = period(query),
    where = {
      ...scope(query),
      createdAt: { gte: p.gte, lt: p.lt },
      ...(query.action
        ? {
            OR: [
              { action: { contains: query.action, mode: 'insensitive' } },
              { actorName: { contains: query.action, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { school: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * 25,
      take: 25,
    }),
    prisma.auditLog.count({ where }),
  ]);
  return {
    items: items.map(({ school, ...item }) => ({
      ...item,
      schoolName: school?.name || '',
      entityLabel: item.entityType,
    })),
    total,
    page: query.page,
    limit: 25,
  };
}
