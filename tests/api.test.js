/**
 * TUJUAN: Uji integrasi yang menjalankan Express dan schema PostgreSQL terisolasi khusus tes.
 * DIPANGGIL DARI: npm.cmd test dari root repo backend.
 * TERHUBUNG KE: Prisma CLI membuat tabel tes; src/app.js menerima request sungguhan melalui fetch tanpa menjalankan index.js.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createTestSchema } from '../scripts/lib/test-schema.mjs';

// DATABASE_URL schema tes ditetapkan pada before() sebelum modul aplikasi diimpor.
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.TEACHER_INVITE_CODE = 'test-invitation-only';
process.env.SEED_DEMO = 'false';
let prisma, server, base, testSchema;
// Setiap nama klien memiliki cookie sendiri untuk mensimulasikan browser/akun yang terpisah.
const clients = {};
/**
 * Kirim request sebagai satu klien uji dan simpan cookie Set-Cookie untuk request berikutnya.
 * @returns {Promise<object>} Status, body JSON, dan cookie untuk diperiksa dengan assert.
 */
async function call(client, path, method = 'GET', body) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: process.env.APP_ORIGIN,
      ...(clients[client] ? { cookie: clients[client] } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const cookie = response.headers.get('set-cookie');
  if (cookie) clients[client] = cookie.split(';')[0];
  return { status: response.status, body: await response.json(), cookie };
}
const account = (role, name) => ({
  role,
  name,
  email: `${name.toLowerCase()}@example.com`,
  password: 'study12345',
  cls: 'X-1',
  school: 'Sekolah Uji',
  consent: true,
});
// Sebelum semua tes: buat schema terpisah/migrasi, isi data minimum, lalu buka app pada port acak.
before(async () => {
  testSchema = await createTestSchema();
  process.env.DATABASE_URL = testSchema.databaseUrl;
  ({ prisma } = await import('../src/db/prisma.js'));
  const { hashPassword } = await import('../src/utils/password.js');
  // Bootstrap hanya untuk fixture; akun guru di bawah dibuat melalui endpoint admin sungguhan.
  await prisma.user.create({
    data: {
      name: 'Admin uji',
      email: 'admin@example.com',
      role: 'admin',
      schoolId: null,
      passwordHash: await hashPassword('study12345'),
      data: {},
    },
  });
  await prisma.classroom.create({ data: { name: 'X-1' } });
  await prisma.schoolState.create({
    data: { content: [], follow: [], attachments: {}, reminders: [] },
  });
  const { default: app } = await import('../src/app.js');
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});
// Sesudah tes: hentikan server, tutup Client, lalu hapus schema tes. Tabel aplikasi tidak di-reset.
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (prisma) await prisma.$disconnect();
  if (testSchema) await testSchema.cleanup();
});

// Skenario utama melintasi route, middleware, service, dan database sungguhan: daftar → simpan → konsultasi → hapus/logout.
test('akun, privasi, konsultasi lintas akun, konflik data, dan pencabutan berbagi', async () => {
  const anonymous = await call('guest', '/state');
  assert.equal(anonymous.status, 200);
  assert.deepEqual(anonymous.body.db.students, {});
  assert.equal((await call('guest', '/student', 'PUT', {})).status, 401);
  assert.equal(
    (await call('teacher', '/auth/register', 'POST', account('guru', 'Teacher'))).status,
    400,
  );
  const beforeCounts = await Promise.all([
    prisma.user.count(),
    prisma.session.count(),
    prisma.consentRecord.count(),
    prisma.auditLog.count(),
  ]);
  // Kode undangan lama tetap tidak boleh membuka pendaftaran guru, meskipun env masih terisi.
  const forbiddenTeacher = await call('teacher', '/auth/register', 'POST', {
    ...account('guru', 'Teacher'),
    inviteCode: process.env.TEACHER_INVITE_CODE,
  });
  assert.equal(forbiddenTeacher.status, 400);
  assert.equal(forbiddenTeacher.cookie, null);
  assert.deepEqual(
    await Promise.all([
      prisma.user.count(),
      prisma.session.count(),
      prisma.consentRecord.count(),
      prisma.auditLog.count(),
    ]),
    beforeCounts,
  );
  assert.equal(
    (await call('guest', '/admin/users', 'POST', account('guru', 'Teacher'))).status,
    401,
  );
  assert.equal(
    (
      await call('admin', '/auth/login', 'POST', {
        role: 'admin',
        email: 'admin@example.com',
        password: 'study12345',
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call('admin', '/admin/users', 'POST', {
        ...account('guru', 'Teacher'),
        schoolId: 'school-default',
        nip: 'NIP-TEST',
      })
    ).status,
    201,
  );
  const teacher = await call('teacher', '/auth/login', 'POST', {
    role: 'guru',
    email: 'teacher@example.com',
    password: 'study12345',
  });
  assert.equal(teacher.status, 200);
  assert.match(teacher.cookie, /HttpOnly/i);
  assert.match(teacher.cookie, /SameSite=Strict/i);
  assert.equal((await call('a', '/auth/register', 'POST', account('siswa', 'Alice'))).status, 201);
  assert.equal((await call('b', '/auth/register', 'POST', account('siswa', 'Budi'))).status, 201);
  assert.equal((await call('a', '/admin/users', 'POST', account('guru', 'Forged'))).status, 403);
  const state = (await call('a', '/state')).body;
  const privateData = state.db.students['alice@example.com'];
  privateData.goal = 'PRIVATE GOAL NEVER SHARED';
  privateData.habit = [1, 2, 3, 4, 1, 2];
  privateData.notes.push({ id: 100, t: 'PRIVATE NOTE', b: 'PRIVATE CONTENT', share: false });
  privateData.refl = { a: ['SHARED REFLECTION', 'Obstacle', 'Next step'], share: true };
  const saved = await call('a', '/student', 'PUT', { revision: state.revision, data: privateData });
  assert.equal(saved.status, 200);
  assert.equal(
    (await call('a', '/student', 'PUT', { revision: 0, data: privateData })).status,
    409,
  );
  assert.equal((await call('a', '/school', 'PUT', {})).status, 403);
  const other = JSON.stringify((await call('b', '/state')).body);
  assert.ok(!other.includes('PRIVATE CONTENT') && !other.includes('SHARED REFLECTION'));
  const teacherView = JSON.stringify((await call('teacher', '/state')).body);
  assert.ok(teacherView.includes('SHARED REFLECTION'));
  assert.ok(!teacherView.includes('PRIVATE GOAL') && !teacherView.includes('PRIVATE CONTENT'));
  const message = {
    id: '1796000000000',
    topic: 'Membagi waktu',
    text: 'Mohon bantuan belajar.',
    shareReflection: true,
  };
  assert.equal((await call('a', '/messages', 'POST', message)).status, 201);
  assert.equal((await call('a', '/messages', 'POST', message)).status, 200); // retry tidak menggandakan pesan
  assert.equal((await call('b', '/messages', 'POST', message)).status, 409);
  const inbox = (await call('teacher', '/state')).body.db.inbox;
  assert.equal(inbox.length, 1);
  assert.equal(
    (
      await call('b', '/messages/' + message.id, 'PATCH', {
        revision: 0,
        reply: 'forged',
        status: 'Selesai',
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call('teacher', '/messages/' + message.id, 'PATCH', {
        revision: inbox[0].revision,
        reply: 'Mulai dari sepuluh menit.',
        status: 'Selesai',
      })
    ).status,
    200,
  );
  const replies = (await call('a', '/state')).body.db.students['alice@example.com'].outbox;
  assert.equal(replies[0].reply, 'Mulai dari sepuluh menit.');
  assert.deepEqual((await call('b', '/state')).body.db.students['budi@example.com'].outbox, []);
  privateData.refl.share = false;
  assert.equal(
    (await call('a', '/student', 'PUT', { revision: saved.body.revision, data: privateData }))
      .status,
    200,
  );
  const shared = (await call('teacher', '/state')).body.db.shared;
  assert.equal(shared.length, 1); // salinan yang dilampirkan ke pesan masih ada
  assert.equal((await call('a', '/student/data', 'DELETE')).status, 200);
  const cleared = (await call('teacher', '/state')).body.db;
  assert.deepEqual(cleared.shared, []);
  assert.deepEqual(cleared.inbox, []);
  const user = await prisma.user.findUnique({ where: { email: 'alice@example.com' } });
  assert.ok(!user.passwordHash.includes('study12345'));
  await call('a', '/auth/logout', 'POST');
  assert.equal((await call('a', '/state')).body.user, null);
  assert.equal(
    (
      await call('a', '/auth/login', 'POST', {
        email: 'alice@example.com',
        password: 'wrong123',
        role: 'siswa',
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await call('a', '/auth/login', 'POST', {
        email: 'alice@example.com',
        password: 'study12345',
        role: 'siswa',
      })
    ).status,
    200,
  );
});
// Skenario penolakan: Origin yang salah dan pendaftaran siswa pada kelas tertutup.
test('permintaan lintas origin dan pendaftaran ke kelas tertutup ditolak', async () => {
  const response = await fetch(base + '/api/auth/logout', {
    method: 'POST',
    headers: { origin: 'https://wrong.example.com' },
  });
  assert.equal(response.status, 403);
  await prisma.classroom.update({
    where: { schoolId_name: { schoolId: 'school-default', name: 'X-1' } },
    data: { open: false },
  });
  assert.equal((await call('c', '/auth/register', 'POST', account('siswa', 'Citra'))).status, 400);
});
