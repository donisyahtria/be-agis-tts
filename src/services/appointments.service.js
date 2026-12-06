/** Janji BK: peserta sekolah yang sama, slot 30 menit, revisi, dan transisi status diperiksa server. */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import {
  requireSchool,
  lockSchool,
  audit,
  assertRevision,
  schoolInstant,
} from '../utils/domain.js';
const select = { id: true, name: true, cls: true };
const participant = (user) => ({
  schoolId: requireSchool(user),
  OR: [{ studentId: user.id }, { teacherId: user.id }],
});
export async function appointments(user) {
  const schoolId = requireSchool(user);
  const [school, items, counselors, students] = await Promise.all([
    prisma.school.findUnique({ where: { id: schoolId } }),
    prisma.appointment.findMany({
      where: participant(user),
      include: { student: { select }, teacher: { select } },
      orderBy: [{ date: 'desc' }, { time: 'asc' }],
    }),
    prisma.user.findMany({
      where: {
        schoolId,
        role: 'guru',
        active: true,
        ...(user.role === 'guru' ? { id: user.id } : {}),
      },
      select,
      orderBy: { name: 'asc' },
    }),
    user.role === 'guru'
      ? prisma.user.findMany({
          where: { schoolId, role: 'siswa', active: true },
          select,
          orderBy: { name: 'asc' },
        })
      : [],
  ]);
  return {
    timezone: school.timezone,
    items: items.map(({ student, teacher, ...a }) => ({
      ...a,
      studentName: student.name,
      teacherName: teacher.name,
    })),
    counselors,
    students,
  };
}
export function changeAppointment(user, id, input) {
  return prisma.$transaction(async (tx) => {
    const schoolId = requireSchool(user);
    await lockSchool(tx, schoolId);
    const previous = id
      ? await tx.appointment.findFirst({ where: { id, ...participant(user) } })
      : null;
    if (id && !previous) throw httpError(404, 'Janji tidak ditemukan.');
    if (id) assertRevision(previous.revision, input.revision);
    if (previous && ['completed', 'cancelled'].includes(previous.status))
      throw httpError(409, 'Janji ini sudah ditutup. Buat janji baru.');
    const { revision, studentId: providedStudent, teacherId: providedTeacher, ...fields } = input;
    const studentId = previous?.studentId || (user.role === 'siswa' ? user.id : providedStudent);
    const teacherId = previous?.teacherId || (user.role === 'guru' ? user.id : providedTeacher);
    if (!studentId || !teacherId) throw httpError(400, 'Pilih peserta janji.');
    const participants = await tx.user.count({
      where: {
        schoolId,
        active: true,
        OR: [
          { id: studentId, role: 'siswa' },
          { id: teacherId, role: 'guru' },
        ],
      },
    });
    if (participants !== 2)
      throw httpError(400, 'Peserta harus aktif dan berasal dari sekolah yang sama.');
    if (user.role === 'siswa' && fields.status && !['pending', 'cancelled'].includes(fields.status))
      throw httpError(403, 'Hanya guru terkait yang dapat mengonfirmasi atau menyelesaikan janji.');
    const changed =
      previous &&
      ['date', 'time', 'topic', 'meetingUrl'].some(
        (k) => fields[k] !== undefined && fields[k] !== previous[k],
      );
    const status = changed ? 'pending' : fields.status || previous?.status || 'pending';
    if (status === 'completed' && previous?.status !== 'confirmed')
      throw httpError(409, 'Konfirmasi janji sebelum menyelesaikannya.');
    const next = { ...previous, ...fields, studentId, teacherId, status, schoolId };
    const school = await tx.school.findUnique({ where: { id: schoolId } });
    if (
      (!previous || changed || status === 'confirmed') &&
      schoolInstant(next.date, next.time, school.timezone) <= new Date()
    )
      throw httpError(400, 'Pilih waktu janji yang akan datang.');
    if (['pending', 'confirmed'].includes(status)) {
      // Periksa juga hari tetangga agar slot 23:45 tidak bertabrakan dengan 00:00 hari berikutnya.
      const calendar = new Date(next.date + 'T12:00:00Z');
      const adjacent = (delta) =>
        new Date(calendar.getTime() + delta * 86400000).toISOString().slice(0, 10);
      const nearby = await tx.appointment.findMany({
        where: {
          schoolId,
          date: { gte: adjacent(-1), lte: adjacent(1) },
          status: { in: ['pending', 'confirmed'] },
          ...(id ? { id: { not: id } } : {}),
          OR: [{ studentId }, { teacherId }],
        },
        select: { date: true, time: true },
      });
      const start = schoolInstant(next.date, next.time, school.timezone).getTime();
      if (
        nearby.some(
          (a) =>
            Math.abs(schoolInstant(a.date, a.time, school.timezone).getTime() - start) < 30 * 60000,
        )
      )
        throw httpError(409, 'Peserta memiliki janji lain dalam slot 30 menit ini.');
    }
    const data = {
      topic: next.topic,
      date: next.date,
      time: next.time,
      meetingUrl: next.meetingUrl,
      status,
    };
    const result = id
      ? await tx.appointment.update({
          where: { id },
          data: { ...data, revision: { increment: 1 } },
        })
      : await tx.appointment.create({ data: { ...data, schoolId, studentId, teacherId } });
    await audit(
      tx,
      user,
      id ? 'appointment.update' : 'appointment.create',
      'Appointment',
      result.id,
    );
    return result;
  });
}
