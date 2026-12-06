/** Aturan bersama domain: sekolah aktif, transaksi serial, audit aman, periode dan revisi. */
import { httpError } from './errors.js';
export const DEFAULT_SCHOOL = 'school-default';

export function requireSchool(user) {
  if (!user.schoolId) throw httpError(403, 'Akun belum terhubung ke sekolah.');
  return user.schoolId;
}
/** Kunci baris sekolah sebelum mutasi bersama untuk mencegah benturan pertanyaan, jadwal, dan JSON sekolah. */
export async function lockSchool(tx, schoolId) {
  await tx.$queryRaw`SELECT "id" FROM "School" WHERE "id"=${schoolId} FOR UPDATE`;
}
/** Semua perubahan hak admin memakai kunci sama agar dua request tidak menghapus admin terakhir. */
export async function lockAdmins(tx) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(781230)::text`;
}
export async function audit(
  tx,
  user,
  action,
  entityType,
  entityId,
  schoolId = user.schoolId,
  summary = 'Perubahan melalui aplikasi.',
) {
  await tx.auditLog.create({
    data: {
      actorId: user.id,
      actorName: user.name,
      schoolId: schoolId || null,
      action,
      entityType,
      entityId: String(entityId),
      summary,
    },
  });
}
export function assertRevision(actual, expected) {
  if (actual !== expected)
    throw httpError(409, 'Data sudah berubah. Perbarui data sebelum mengedit kembali.');
}
export function calendarDate(now = new Date(), timezone = 'Asia/Jakarta') {
  return now.toLocaleDateString('en-CA', { timeZone: timezone });
}
/** Zona Indonesia tidak memiliki DST; konversi tanggal sekolah dibuat eksplisit agar filter tidak bergeser. */
export function schoolInstant(date, time = '00:00', timezone = 'Asia/Jakarta') {
  const offset = { 'Asia/Jakarta': '+07:00', 'Asia/Makassar': '+08:00', 'Asia/Jayapura': '+09:00' }[
    timezone
  ];
  if (!offset) throw httpError(400, 'Zona waktu sekolah belum didukung.');
  return new Date(`${date}T${time}:00${offset}`);
}
export function period(query, defaultDays = 7) {
  const to = query.to || calendarDate(),
    d = new Date(to + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - defaultDays + 1);
  const from = query.from || d.toISOString().slice(0, 10);
  if (from > to || new Date(to) - new Date(from) >= 366 * 86400000)
    throw httpError(400, 'Rentang tanggal tidak valid atau lebih dari 366 hari.');
  return {
    from,
    to,
    gte: schoolInstant(from),
    lt: new Date(schoolInstant(to).getTime() + 86400000),
  };
}
