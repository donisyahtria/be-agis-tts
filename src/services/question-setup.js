/** Seed pertanyaan per sekolah. Dipanggil seed dan layanan pertanyaan di dalam kunci transaksi sekolah. */
const initial = {
  habit: [
    [
      'Saya membuat jadwal belajar agar lebih teratur.',
      'I create a study schedule to stay organized.',
    ],
    [
      'Saya tahu langkah pertama saat akan mulai belajar.',
      'I know the first small step to take when starting to study.',
    ],
    [
      'Saya mampu membagi waktu belajar, tugas, dan istirahat.',
      'I can balance time between studying, homework, and rest.',
    ],
    ['Saya menjauhkan HP ketika belajar.', 'I keep my smartphone away while studying.'],
    ['Saya belajar di tempat yang nyaman.', 'I study in a comfortable environment.'],
    [
      'Saya mengevaluasi hasil belajar untuk tahu materi yang belum paham.',
      'I review my study results to identify topics I need to improve.',
    ],
  ],
  reflection: [
    [
      'Strategi belajar apa yang berhasil minggu ini?',
      'Which study strategy worked well this week?',
    ],
    ['Hambatan apa yang paling sering muncul?', 'What obstacle appeared most frequently?'],
    [
      'Satu perbaikan kecil apa yang akan kamu coba pekan depan?',
      'What one small improvement will you try next week?',
    ],
  ],
};
export async function snapshotQuestions(tx, schoolId, kind, version) {
  const definition = await tx.question.findMany({
    where: { schoolId, kind, active: true },
    orderBy: [{ order: 'asc' }, { id: 'asc' }],
  });
  await tx.questionnaireVersion.create({ data: { schoolId, kind, version, definition } });
  return definition;
}
export async function ensureQuestions(tx, schoolId) {
  for (const kind of Object.keys(initial)) {
    if (await tx.questionSet.findUnique({ where: { schoolId_kind: { schoolId, kind } } })) continue;
    await tx.questionSet.create({ data: { schoolId, kind } });
    await tx.question.createMany({
      data: initial[kind].map(([textId, textEn], i) => ({
        schoolId,
        kind,
        textId,
        textEn,
        order: i + 1,
      })),
    });
    await snapshotQuestions(tx, schoolId, kind, 1);
  }
}
