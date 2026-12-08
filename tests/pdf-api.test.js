/** Pengujian HTTP + PostgreSQL sungguhan pada schema acak: tiga peran, dua sekolah, versi, izin dan laporan. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createTestSchema } from '../scripts/lib/test-schema.mjs';
process.env.APP_ORIGIN = 'http://localhost:5173';
let prisma,
  fixture,
  server,
  base,
  adminId,
  schoolA = 'school-default',
  schoolB,
  teacherA,
  teacherB,
  studentA,
  studentB;
const cookies = {};
async function request(client, path, method = 'GET', body) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: {
      origin: process.env.APP_ORIGIN,
      'content-type': 'application/json',
      ...(cookies[client] ? { cookie: cookies[client] } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const cookie = response.headers.get('set-cookie');
  if (cookie) cookies[client] = cookie.split(';')[0];
  const data = response.headers.get('content-type')?.includes('json')
    ? await response.json()
    : Buffer.from(await response.arrayBuffer());
  return { status: response.status, body: data, headers: response.headers };
}
async function ok(client, path, method = 'GET', body, status = 200) {
  const r = await request(client, path, method, body);
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body;
}
const password = 'test-strong-123';
const login = (client, email, role) => ok(client, '/auth/login', 'POST', { email, password, role });
async function addUser(role, name, schoolId = schoolA) {
  return ok(
    'admin',
    '/admin/users',
    'POST',
    {
      role,
      name,
      email: name + '@test.local',
      password,
      schoolId,
      cls: role === 'siswa' ? 'X-1' : '',
      nip: role === 'guru' ? 'NIP-' + name : '',
    },
    201,
  );
}
before(async () => {
  fixture = await createTestSchema();
  process.env.DATABASE_URL = fixture.databaseUrl;
  ({ prisma } = await import('../src/db/prisma.js'));
  const { hashPassword } = await import('../src/utils/password.js');
  const { emptyStudent } = await import('../src/validations/student.schema.js');
  const admin = await prisma.user.create({
    data: {
      name: 'Admin uji',
      email: 'admin@test.local',
      role: 'admin',
      schoolId: null,
      data: emptyStudent(),
      passwordHash: await hashPassword(password),
    },
  });
  adminId = admin.id;
  await prisma.classroom.create({ data: { name: 'X-1' } });
  await prisma.schoolState.create({
    data: { content: [], follow: [], attachments: {}, reminders: [] },
  });
  const { default: app } = await import('../src/app.js');
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  await login('admin', 'admin@test.local', 'admin');
  schoolB = (
    await ok(
      'admin',
      '/admin/schools',
      'POST',
      { name: 'Sekolah Kedua', code: 'KEDUA', address: 'Alamat uji' },
      201,
    )
  ).id;
  assert.deepEqual(
    (
      await prisma.classroom.findMany({
        where: { schoolId: schoolB },
        orderBy: { name: 'asc' },
        select: { name: true, open: true },
      })
    ).map((classroom) => classroom),
    [
      { name: 'X', open: true },
      { name: 'XI', open: true },
      { name: 'XII', open: true },
    ],
  );
  await prisma.classroom.create({ data: { schoolId: schoolB, name: 'X-1' } });
  teacherA = await addUser('guru', 'teacher-a');
  teacherB = await addUser('guru', 'teacher-b', schoolB);
  studentA = await addUser('siswa', 'student-a');
  studentB = await addUser('siswa', 'student-b', schoolB);
  for (const [key, u] of [
    ['teacherA', teacherA],
    ['teacherB', teacherB],
    ['studentA', studentA],
    ['studentB', studentB],
  ])
    await login(key, u.email, u.role);
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (prisma) await prisma.$disconnect();
  if (fixture) await fixture.cleanup();
});

// Pengujian lain di bawah berbagi fixture secara berurutan agar perjalanan data mudah ditelusuri.

test('peran admin terpisah, sekolah/kelas sama tidak mencampur data dan session nonaktif dicabut', async () => {
  const denied = await request('studentA', '/admin/users');
  assert.equal(denied.status, 403);
  assert.equal(denied.body.messageEn, 'This feature is for administrators only.');
  assert.equal((await request('teacherA', '/admin/reports')).status, 403);
  assert.equal((await request('admin', '/student/learning')).status, 403);
  assert.equal((await request('guest', '/teacher/needs')).status, 401);
  assert.equal(
    (
      await request('guest', '/auth/register', 'POST', {
        role: 'admin',
        name: 'Illegal admin',
        email: 'illegal@test.local',
        password,
        consent: true,
      })
    ).status,
    400,
  );
  const schools = await ok('guest', '/public/schools');
  assert.equal(schools.items.length, 2);
  assert.equal(
    schools.items.every((s) =>
      ['X', 'XI', 'XII'].every((name) => s.classes.some((c) => c.name === name)),
    ),
    true,
  );
  await ok(
    'studentA',
    '/messages',
    'POST',
    { id: '1780000000001', topic: 'Topik', text: 'PRIVATE SCHOOL A', shareReflection: false },
    201,
  );
  const other = await ok('teacherB', '/state');
  assert.equal(other.db.inbox.length, 0);
  assert.equal(other.db.classes.find((classroom) => classroom.n === 'X-1').siswa, 1);
  assert.equal(
    (
      await request('teacherB', '/messages/1780000000001', 'PATCH', {
        reply: 'intrusion',
        status: 'Selesai',
        revision: 0,
      })
    ).status,
    409,
  );
  const state = await ok('teacherA', '/state');
  assert.equal(state.db.inbox.length, 1);
  assert.equal(state.db.classes.find((classroom) => classroom.n === 'X-1').siswa, 1);
  await ok('teacherA', '/school', 'PUT', {
    revision: state.schoolRevision,
    classes: [{ n: 'X-1', open: false }],
    content: [],
    follow: [],
    guideAttachments: {},
    guruReminders: [],
  });
  assert.equal((await ok('teacherB', '/state')).db.classes[0].open, true);
  await ok('admin', '/admin/users/' + studentB.id, 'PATCH', { active: false });
  assert.equal((await request('studentB', '/student/learning')).status, 401);
  assert.equal(
    (
      await request('studentB', '/auth/login', 'POST', {
        email: studentB.email,
        password,
        role: 'siswa',
      })
    ).status,
    401,
  );
  await ok('admin', '/admin/users/' + studentB.id, 'PATCH', { active: true });
  await login('studentB', studentB.email, 'siswa');
  assert.equal(
    (await request('admin', '/admin/users/' + adminId, 'PATCH', { active: false })).status,
    400,
  );
  assert.equal(
    (await request('admin', '/admin/users/' + studentA.id, 'PATCH', { schoolId: schoolB })).status,
    409,
  );
  const own = await ok('admin', '/state');
  assert.deepEqual(own.db.students, {});
  assert.deepEqual(own.db.inbox, []);
  assert.equal(JSON.stringify(await ok('admin', '/admin/users')).includes('passwordHash'), false);
});

test('hanya admin mengelola lampiran; materi lama, isolasi sekolah dan revisi sekolah tetap terjaga', async () => {
  const path = '/admin/materials/' + schoolA;
  const legacy = {
    id: 1001,
    type: 'file',
    title: 'Materi lama',
    url: 'https://example.org/legacy.pdf',
    note: '',
  };
  await prisma.schoolState.update({
    where: { schoolId: schoolA },
    data: { attachments: { 0: [legacy] } },
  });
  const initial = await ok('admin', path);
  assert.deepEqual(initial.guideAttachments['0'], [legacy]);
  assert.deepEqual(Object.keys(initial).sort(), [
    'guideAttachments',
    'revision',
    'schoolId',
    'schoolName',
  ]);
  for (const client of ['teacherA', 'studentA', 'guest']) {
    const expected = client === 'guest' ? 401 : 403;
    assert.equal((await request(client, path)).status, expected);
    assert.equal(
      (await request(client, path, 'PUT', { revision: initial.revision, guideAttachments: {} }))
        .status,
      expected,
    );
  }
  const teacherPayload = (state) => ({
    revision: state.schoolRevision,
    classes: state.db.classes,
    content: state.db.content,
    follow: state.db.follow,
    guruReminders: state.db.guruReminders,
  });
  const teacherState = await ok('teacherA', '/state');
  assert.equal(teacherState.db.adminUnlocked, false);
  const forged = await request('teacherA', '/school', 'PUT', {
    ...teacherPayload(teacherState),
    guideAttachments: {},
  });
  assert.equal(forged.status, 403);
  assert.equal(forged.body.messageEn, 'Only administrators can manage learning attachments.');
  assert.deepEqual((await ok('admin', path)).guideAttachments, initial.guideAttachments);
  const note = {
    id: 1002,
    type: 'note',
    title: 'PRIVATE MATERIAL TITLE',
    url: '',
    note: 'Langkah belajar',
  };
  const saved = await ok('admin', path, 'PUT', {
    revision: initial.revision,
    guideAttachments: { 0: [legacy, note] },
  });
  assert.equal(saved.revision, initial.revision + 1);
  for (const client of ['teacherA', 'studentA', 'guest'])
    assert.deepEqual((await ok(client, '/state')).db.guideAttachments['0'], [legacy, note]);
  assert.deepEqual((await ok('studentB', '/state')).db.guideAttachments, {});
  assert.deepEqual((await ok('admin', '/admin/materials/' + schoolB)).guideAttachments, {});
  assert.equal(
    (await request('admin', path, 'PUT', { revision: initial.revision, guideAttachments: {} }))
      .status,
    409,
  );
  // Simpan guru tanpa field lampiran tidak menghapus materi admin, dan menaikkan revisi bersama.
  const afterAdmin = await ok('teacherA', '/state');
  await ok('teacherA', '/school', 'PUT', teacherPayload(afterAdmin));
  const afterTeacher = await ok('admin', path);
  assert.deepEqual(afterTeacher.guideAttachments, saved.guideAttachments);
  assert.equal(
    (await request('admin', path, 'PUT', { revision: saved.revision, guideAttachments: {} }))
      .status,
    409,
  );
  for (const attachments of [
    { 0: [{ ...legacy, url: 'javascript:alert(1)' }] },
    { 0: [{ ...legacy, url: '' }] },
    { 0: [legacy, legacy] },
    { 9: [legacy] },
  ])
    assert.equal(
      (
        await request('admin', path, 'PUT', {
          revision: afterTeacher.revision,
          guideAttachments: attachments,
        })
      ).status,
      400,
    );
  const changed = {
    ...legacy,
    title: 'Materi diperbarui',
    type: 'video',
    url: 'https://example.org/video',
  };
  await ok('admin', path, 'PUT', {
    revision: afterTeacher.revision,
    guideAttachments: { 0: [changed] },
  });
  assert.equal((await ok('studentA', '/state')).db.guideAttachments['0'][0].title, changed.title);
  // Frontend guru lama boleh mengirim salinan identik, tetapi service tidak pernah menulisnya.
  const compatible = await ok('teacherA', '/state');
  await ok('teacherA', '/school', 'PUT', {
    ...teacherPayload(compatible),
    guideAttachments: compatible.db.guideAttachments,
  });
  const final = await ok('admin', path);
  await ok('admin', path, 'PUT', { revision: final.revision, guideAttachments: {} });
  assert.deepEqual((await ok('studentA', '/state')).db.guideAttachments, {});
  assert.equal((await request('admin', '/admin/materials/missing-school')).status, 404);
  const logs = await prisma.auditLog.findMany({ where: { action: 'materials.update' } });
  assert.ok(logs.length >= 3);
  assert.ok(logs.every((log) => log.actorId === adminId && log.schoolId === schoolA));
  assert.equal(JSON.stringify(logs).includes(note.title), false);
  assert.equal(JSON.stringify(logs).includes(legacy.url), false);
});

test('pertanyaan per sekolah, revisi respons, izin terpisah dan agregat kelompok minimum lima', async () => {
  let set = await ok('studentA', '/questionnaires?kind=habit');
  assert.equal(set.questions.length, 6);
  const otherSet = await ok('studentB', '/questionnaires?kind=habit');
  assert.notEqual(set.questions[0].id, otherSet.questions[0].id);
  const payload = {
    version: set.version,
    revision: 0,
    answers: set.questions.map((q) => ({ questionId: q.id, value: 1 })),
    share: false,
    allowAggregate: false,
  };
  await ok('studentA', '/student/questionnaires/habit', 'PUT', payload);
  assert.equal(
    (await request('studentA', '/student/questionnaires/habit', 'PUT', payload)).status,
    409,
  );
  assert.equal((await ok('teacherA', '/teacher/needs?classroom=X-1&from=&to=')).suppressed, true);
  const students = [studentA];
  for (let i = 0; i < 4; i++) students.push(await addUser('siswa', 'aggregate-' + i));
  for (let i = 0; i < students.length; i++) {
    const student = students[i];
    if (i) await login('aggregate' + i, student.email, 'siswa');
    const client = i ? 'aggregate' + i : 'studentA';
    const q = await ok(client, '/questionnaires?kind=habit');
    await ok(client, '/student/questionnaires/habit', 'PUT', {
      ...payload,
      revision: q.revision,
      answers: q.questions.map((a) => ({ questionId: a.id, value: 1 })),
      allowAggregate: true,
    });
  }
  let needs = await ok('teacherA', '/teacher/needs?classroom=X-1');
  assert.equal(needs.respondents, 5);
  assert.equal(needs.themes[0].percent, 100);
  assert.equal(needs.suppressed, false);
  assert.equal(JSON.stringify(needs).includes(studentA.email), false);
  assert.equal((await ok('teacherB', '/teacher/needs?classroom=X-1')).suppressed, true);
  const qid = set.questions[0].id;
  assert.equal(
    (await request('teacherB', '/teacher/questions/' + qid, 'PATCH', { textId: 'Palsu' })).status,
    404,
  );
  await ok('teacherA', '/teacher/questions/' + qid, 'PATCH', { textId: 'Pertanyaan diperbarui' });
  assert.equal(
    (await request('studentA', '/student/questionnaires/habit', 'PUT', { ...payload, revision: 2 }))
      .status,
    409,
  );
  assert.equal((await ok('teacherA', '/teacher/needs?classroom=X-1')).suppressed, true);
  const old = await prisma.questionnaireResponse.findUnique({
    where: { userId_kind: { userId: studentA.id, kind: 'habit' } },
  });
  assert.notEqual(old.answers[0].textId, 'Pertanyaan diperbarui');
  const changedSet = await ok('studentA', '/questionnaires?kind=habit');
  assert.deepEqual(changedSet.answers, []);
  assert.equal(changedSet.previousResponse.answers[0].textId, old.answers[0].textId);
  assert.equal(
    await prisma.questionnaireVersion.count({ where: { schoolId: schoolA, kind: 'habit' } }),
    2,
  );
  const reflection = await ok('studentA', '/questionnaires?kind=reflection');
  await ok('studentA', '/student/questionnaires/reflection', 'PUT', {
    version: reflection.version,
    revision: 0,
    answers: reflection.questions.map((q, i) => ({
      questionId: q.id,
      value: i === 0 ? 'PRIVATE REFLECTION SNAPSHOT' : '',
    })),
    share: false,
    allowAggregate: true,
  });
  assert.equal(
    JSON.stringify(await ok('teacherA', '/state')).includes('PRIVATE REFLECTION SNAPSHOT'),
    false,
  );
  const permissions = await ok('studentA', '/student/privacy');
  assert.equal(
    permissions.consents.some((c) => c.purposeId === 'reflection.share' && c.allowed === false),
    true,
  );
});

test('target/evaluasi/blok memakai kepemilikan dan revisi, tanggal/urutan jam ditolak jika salah', async () => {
  const goal = await ok(
    'studentA',
    '/student/goals',
    'POST',
    { date: '2026-12-03', text: 'TARGET PRIVATE' },
    201,
  );
  assert.equal(
    (await request('studentB', '/student/goals/' + goal.id, 'PATCH', { done: true, revision: 0 }))
      .status,
    404,
  );
  await ok('studentA', '/student/goals/' + goal.id, 'PATCH', { done: true, revision: 0 });
  assert.equal((await request('studentA', '/student/goals/' + goal.id, 'DELETE')).status, 400);
  assert.equal(
    (await request('studentA', '/student/goals/' + goal.id + '?revision=0', 'DELETE')).status,
    409,
  );
  const evaluation = { worked: 'Selesai membaca', obstacle: '', next: 'Latihan', revision: 0 };
  await ok('studentA', '/student/evaluations/2026-12-03', 'PUT', evaluation);
  assert.equal(
    (await request('studentA', '/student/evaluations/2026-12-03', 'PUT', evaluation)).status,
    409,
  );
  await ok('studentA', '/student/evaluations/2026-12-04', 'PUT', evaluation);
  assert.equal(
    (await request('studentA', '/student/goals', 'POST', { date: '2026-02-30', text: 'bad' }))
      .status,
    400,
  );
  const block = await ok(
    'studentA',
    '/student/schedule-blocks',
    'POST',
    { day: 7, start: '19:00', end: '19:30', activity: 'break', text: 'Istirahat' },
    201,
  );
  assert.equal(
    (
      await request('studentA', '/student/schedule-blocks/' + block.id, 'PATCH', {
        start: '20:00',
        revision: 0,
      })
    ).status,
    400,
  );
  assert.equal((await ok('studentA', '/student/learning')).evaluations.length, 2);
  assert.equal((await ok('studentB', '/student/learning')).goals.length, 0);
});

test('jadwal bersama menolak lintas sekolah, benturan dan revisi lama; hanya guru terkait mengonfirmasi', async () => {
  const date = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    draft = {
      teacherId: teacherA.id,
      topic: 'Belajar',
      date,
      time: '10:00',
      meetingUrl: 'https://meet.example.com/study',
    };
  assert.equal((await request('studentB', '/appointments', 'POST', draft)).status, 400);
  assert.equal(
    (await request('studentA', '/appointments', 'POST', { ...draft, date: '2000-01-01' })).status,
    400,
  );
  const a = await ok('studentA', '/appointments', 'POST', draft, 201);
  assert.equal(
    (
      await request('studentA', '/appointments/' + a.id, 'PATCH', {
        status: 'confirmed',
        revision: 0,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request('teacherB', '/appointments/' + a.id, 'PATCH', {
        status: 'confirmed',
        revision: 0,
      })
    ).status,
    404,
  );
  assert.equal(
    (await request('studentA', '/appointments', 'POST', { ...draft, time: '10:15' })).status,
    409,
  );
  await ok('teacherA', '/appointments/' + a.id, 'PATCH', { status: 'confirmed', revision: 0 });
  assert.equal(
    (
      await request('teacherA', '/appointments/' + a.id, 'PATCH', {
        status: 'completed',
        revision: 0,
      })
    ).status,
    409,
  );
  const changed = await ok('studentA', '/appointments/' + a.id, 'PATCH', {
    time: '11:00',
    revision: 1,
  });
  assert.equal(changed.status, 'pending');
  await ok('teacherA', '/appointments/' + a.id, 'PATCH', { status: 'confirmed', revision: 2 });
  await ok('teacherA', '/appointments/' + a.id, 'PATCH', { status: 'completed', revision: 3 });
  assert.equal(
    (await request('studentA', '/appointments/' + a.id, 'PATCH', { time: '12:00', revision: 4 }))
      .status,
    409,
  );
  assert.equal((await ok('teacherB', '/appointments')).items.length, 0);
  await ok('studentA', '/appointments', 'POST', { ...draft, time: '23:45' }, 201);
  const tomorrow = new Date(Date.parse(date + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  assert.equal(
    (
      await request('studentA', '/appointments', 'POST', {
        ...draft,
        date: tomorrow,
        time: '00:00',
      })
    ).status,
    409,
  );
});

test('ekspor XLSX valid, laporan terfilter dan audit tidak berisi isi pesan/password', async () => {
  const now = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const rows = (await ok('admin', `/admin/reports?schoolId=${schoolA}&from=${now}&to=${now}`))
    .items;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].total, 1);
  assert.equal(
    (await request('admin', '/admin/reports?from=2026-12-10&to=2026-12-01')).status,
    400,
  );
  const r = await request('admin', '/admin/reports/export?schoolId=' + schoolA);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /spreadsheetml/);
  assert.equal(r.body.readUInt32LE(0), 0x04034b50);
  const file = join(tmpdir(), `tts-report-${process.pid}.xlsx`);
  writeFileSync(file, r.body);
  try {
    execFileSync('python', [
      '-c',
      'import zipfile,sys,xml.etree.ElementTree as E; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; [E.fromstring(z.read(n)) for n in z.namelist()]; assert "xl/worksheets/sheet1.xml" in z.namelist()',
      file,
    ]);
  } finally {
    unlinkSync(file);
  }
  const a = await ok('admin', '/admin/audit');
  const text = JSON.stringify(a);
  assert.equal(text.includes(password), false);
  assert.equal(text.includes('PRIVATE SCHOOL A'), false);
  assert.equal(text.includes('TARGET PRIVATE'), false);
  const summary = await ok('admin', '/admin/summary');
  assert.equal(summary.metrics.schools, 2);
  assert.equal(summary.metrics.urgentRequests, null);
  assert.equal(summary.activity.length, 7);
  await ok('admin', '/admin/product-checks/privacy', 'PUT', {
    status: 'passed',
    note: 'Pemeriksaan manual metadata.',
  });
  assert.equal((await ok('admin', '/admin/product-checks')).items[0].status, 'passed');
});

test('penghapusan data menarik lampiran dan kutipan otomatis; akun/metadata audit tetap ada', async () => {
  const q = await ok('studentA', '/questionnaires?kind=reflection');
  const payload = {
    version: q.version,
    revision: q.revision,
    answers: q.questions.map((a, i) => ({
      questionId: a.id,
      value: i === 0 ? 'SHARED DELETABLE' : '',
    })),
    share: true,
    allowAggregate: false,
  };
  await ok('studentA', '/student/questionnaires/reflection', 'PUT', payload);
  await ok(
    'studentA',
    '/messages',
    'POST',
    { id: '1780000000002', topic: 'Belajar', text: 'Pesan', shareReflection: true },
    201,
  );
  assert.equal(
    (
      await request('studentA', '/messages', 'POST', {
        id: '1780000000002',
        topic: 'Belajar',
        text: 'Pesan',
        shareReflection: false,
      })
    ).status,
    409,
  );
  let state = await ok('teacherA', '/state');
  const entry = state.db.shared.find(
    (e) => e.text === 'SHARED DELETABLE' && !e.id.startsWith('message-'),
  );
  assert.equal(entry.id.includes(studentA.id), false);
  assert.equal(JSON.stringify(state.db.shared).includes('sourceUserIds'), false);
  const save = (s) => ({
    revision: s.schoolRevision,
    classes: s.db.classes,
    content: s.db.content,
    follow: s.db.follow,
    guideAttachments: s.db.guideAttachments,
    guruReminders: s.db.guruReminders,
  });
  state.db.follow.push({
    id: 123,
    text: 'Tindak lanjut: ' + entry.text.slice(0, 150),
    done: false,
    sourceKey: entry.id,
  });
  await ok('teacherA', '/school', 'PUT', save(state));
  await ok('studentA', '/student/questionnaires/reflection', 'PUT', {
    ...payload,
    revision: payload.revision + 1,
    share: false,
  });
  state = await ok('teacherA', '/state');
  assert.equal(state.db.follow.length, 0);
  assert.equal(
    state.db.shared.some((e) => e.id === 'message-1780000000002'),
    true,
  );
  const snapshot = state.db.shared.find((e) => e.id === 'message-1780000000002');
  state.db.follow.push({
    id: 124,
    text: 'Tindak lanjut: ' + snapshot.text.slice(0, 150),
    done: false,
    sourceKey: snapshot.id,
  });
  await ok('teacherA', '/school', 'PUT', save(state));
  await ok('studentA', '/student/data', 'DELETE');
  state = await ok('teacherA', '/state');
  assert.equal(state.db.follow.length, 0);
  assert.equal(state.db.shared.length, 0);
  assert.equal(state.db.inbox.length, 0);
  const learning = await ok('studentA', '/student/learning');
  assert.deepEqual(
    [learning.goals.length, learning.evaluations.length, learning.scheduleBlocks.length],
    [0, 0, 0],
  );
  assert.equal((await ok('studentA', '/appointments')).items.length, 0);
  assert.equal((await ok('studentA', '/state')).user.id, studentA.id);
  assert.equal(await prisma.questionnaireResponse.count({ where: { userId: studentA.id } }), 0);
});

test('profil guru tidak memindahkan sekolah dan reset password mencabut sesi perangkat lain', async () => {
  await login('teacherA-other', teacherA.email, 'guru');
  const changed = await ok('teacherA', '/account', 'PATCH', {
    name: 'Guru nama baru',
    school: 'Tidak boleh pindah',
    password: 'changed-secure-123',
  });
  assert.equal(changed.user.schoolId, schoolA);
  assert.notEqual(changed.user.school, 'Tidak boleh pindah');
  assert.equal((await request('teacherA-other', '/appointments')).status, 401);
  assert.equal((await request('teacherA', '/appointments')).status, 200);
});

test('sekolah nonaktif mencabut akses, dan dua admin tidak dapat menonaktifkan satu sama lain hingga tanpa admin', async () => {
  await ok('admin', '/admin/schools/' + schoolB, 'PATCH', { active: false });
  assert.equal((await request('teacherB', '/appointments')).status, 401);
  assert.equal(
    (await ok('guest', '/public/schools')).items.some((s) => s.id === schoolB),
    false,
  );
  await ok('admin', '/admin/schools/' + schoolB, 'PATCH', { active: true });
  const second = await addUser('admin', 'admin-second');
  await login('admin-second', second.email, 'admin');
  const results = await Promise.all([
    request('admin', '/admin/users/' + second.id, 'PATCH', { active: false }),
    request('admin-second', '/admin/users/' + adminId, 'PATCH', { active: false }),
  ]);
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(
    results.some((r) => [401, 409].includes(r.status)),
    true,
  );
  assert.equal(await prisma.user.count({ where: { role: 'admin', active: true } }), 1);
});
