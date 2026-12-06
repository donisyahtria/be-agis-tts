/** Bank soal guru → snapshot versi → jawaban siswa → rekap yang sudah disaring server. */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { requireSchool, lockSchool, audit, assertRevision, period } from '../utils/domain.js';
import { ensureQuestions, snapshotQuestions } from './question-setup.js';
import { removeFollowCopies } from './sharing.service.js';

export function withQuestions(user, work) {
  const schoolId = requireSchool(user);
  return prisma.$transaction(async (tx) => {
    await lockSchool(tx, schoolId);
    await ensureQuestions(tx, schoolId);
    return work(tx, schoolId);
  });
}
export function teacherQuestions(user, kind) {
  return withQuestions(user, (tx, schoolId) =>
    tx.question.findMany({ where: { schoolId, kind }, orderBy: [{ order: 'asc' }, { id: 'asc' }] }),
  );
}
export function changeQuestion(user, id, input) {
  return withQuestions(user, async (tx, schoolId) => {
    const previous = id ? await tx.question.findFirst({ where: { id, schoolId } }) : null;
    if (id && !previous) throw httpError(404, 'Pertanyaan tidak ditemukan.');
    if (previous && input.kind && input.kind !== previous.kind)
      throw httpError(400, 'Jenis pertanyaan tidak dapat diubah. Buat pertanyaan baru.');
    if (!id && (await tx.question.count({ where: { schoolId, kind: input.kind } })) >= 100)
      throw httpError(400, 'Maksimal 100 pertanyaan per jenis.');
    const question = id
      ? await tx.question.update({ where: { id }, data: { ...input, version: { increment: 1 } } })
      : await tx.question.create({ data: { ...input, schoolId } });
    const set = await tx.questionSet.update({
      where: { schoolId_kind: { schoolId, kind: question.kind } },
      data: { version: { increment: 1 } },
    });
    await snapshotQuestions(tx, schoolId, question.kind, set.version);
    await audit(tx, user, id ? 'question.update' : 'question.create', 'Question', question.id);
    return question;
  });
}
export function questionnaire(user, kind) {
  return withQuestions(user, async (tx, schoolId) => {
    const set = await tx.questionSet.findUnique({ where: { schoolId_kind: { schoolId, kind } } });
    const questions = await tx.question.findMany({
      where: { schoolId, kind, active: true },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
    const response = await tx.questionnaireResponse.findUnique({
      where: { userId_kind: { userId: user.id, kind } },
    });
    // Jawaban lama ditampilkan hanya pada versi awal. Tidak memberi izin agregasi secara otomatis.
    const legacy = kind === 'habit' ? user.data.habit : user.data.refl?.a;
    const answers = response
      ? response.version === set.version
        ? response.answers
        : []
      : set.version === 1 && legacy
        ? questions.map((q, i) => ({ questionId: q.id, value: legacy[i] ?? '' }))
        : [];
    return {
      version: set.version,
      revision: response?.revision ?? 0,
      // Jangan menempelkan jawaban versi lama pada teks soal baru walau ID pertanyaannya tetap sama.
      previousResponse:
        response && response.version !== set.version
          ? { version: response.version, answers: response.answers, updatedAt: response.updatedAt }
          : null,
      questions: questions.map((q) => ({
        id: q.id,
        textId: q.textId,
        textEn: q.textEn,
        required: kind === 'habit',
      })),
      answers,
      share: response?.share ?? (kind === 'reflection' && !!user.data.refl?.share),
      allowAggregate: response?.allowAggregate ?? false,
    };
  });
}
export function saveAnswers(user, kind, input) {
  return withQuestions(user, async (tx, schoolId) => {
    const set = await tx.questionSet.findUnique({ where: { schoolId_kind: { schoolId, kind } } });
    assertRevision(set.version, input.version);
    const current = await tx.questionnaireResponse.findUnique({
      where: { userId_kind: { userId: user.id, kind } },
    });
    assertRevision(current?.revision ?? 0, input.revision);
    const questions = await tx.question.findMany({
      where: { schoolId, kind, active: true },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
    if (
      input.answers.length !== questions.length ||
      new Set(input.answers.map((a) => a.questionId)).size !== questions.length
    )
      throw httpError(400, 'Jawab seluruh pertanyaan aktif tepat satu kali.');
    const answers = questions.map((q) => {
      const value = input.answers.find((a) => a.questionId === q.id)?.value;
      if (kind === 'habit' ? typeof value !== 'number' : typeof value !== 'string')
        throw httpError(400, 'Jenis jawaban tidak sesuai pertanyaan.');
      return { questionId: q.id, textId: q.textId, textEn: q.textEn, value };
    });
    if (kind === 'reflection' && !answers.some((a) => a.value.trim()))
      throw httpError(400, 'Isi minimal satu jawaban refleksi.');
    if (kind === 'habit' && input.share)
      throw httpError(400, 'Izin berbagi teks hanya untuk refleksi.');
    const data = {
      schoolId,
      classroom: user.cls,
      version: set.version,
      answers,
      share: input.share,
      allowAggregate: input.allowAggregate,
      revision: (current?.revision ?? 0) + 1,
    };
    // Menarik berbagi juga menarik kutipan otomatis refleksi utama. Lampiran pesan memiliki izin tersendiri.
    if (!input.share) await removeFollowCopies(tx, user, [`${user.id}-reflection`]);
    const saved = await tx.questionnaireResponse.upsert({
      where: { userId_kind: { userId: user.id, kind } },
      create: { ...data, userId: user.id, kind },
      update: data,
    });
    for (const [purpose, allowed] of [
      [`${kind}.share`, input.share],
      [`${kind}.aggregate`, input.allowAggregate],
    ])
      await tx.consentRecord.create({
        data: { userId: user.id, purpose, allowed, version: String(set.version) },
      });
    await audit(tx, user, 'questionnaire.save', 'QuestionnaireResponse', saved.id);
    return { ok: true, revision: saved.revision };
  });
}
export function classNeeds(user, query) {
  return withQuestions(user, async (tx, schoolId) => {
    const p = period(query);
    const set = await tx.questionSet.findUnique({
      where: { schoolId_kind: { schoolId, kind: 'habit' } },
    });
    const responses = await tx.questionnaireResponse.findMany({
      where: {
        schoolId,
        kind: 'habit',
        version: set.version,
        allowAggregate: true,
        ...(query.classroom ? { classroom: query.classroom } : {}),
        updatedAt: { gte: p.gte, lt: p.lt },
        user: { active: true, schoolId, role: 'siswa' },
      },
    });
    const minimum = 5,
      suppressed = responses.length < minimum;
    const questions = await tx.question.findMany({
      where: { schoolId, kind: 'habit', active: true },
      orderBy: { order: 'asc' },
    });
    return {
      respondents: suppressed ? null : responses.length,
      suppressed,
      periodLabel: `${p.from} – ${p.to} (WIB)`,
      themes: suppressed
        ? []
        : questions.flatMap((q) => {
            const values = responses
              .map((r) => r.answers.find((a) => a.questionId === q.id)?.value)
              .filter((v) => typeof v === 'number');
            return values.length < minimum
              ? []
              : [
                  {
                    labelId: q.textId,
                    labelEn: q.textEn,
                    percent: Math.round((100 * values.filter((v) => v < 3).length) / values.length),
                    respondents: values.length,
                  },
                ];
          }),
      methodDescription: `Rekap eksploratif kebiasaan versi ${set.version}: persentase jawaban 1–2 dari respons berizin pada versi yang sama. Minimum ${minimum} siswa per kelompok dan pertanyaan; kelompok lebih kecil disembunyikan. Bukan instrumen diagnosis atau hasil validasi ahli.`,
      methodDescriptionEn: `Exploratory habit summary, version ${set.version}: percentage of answers 1–2 among consenting responses on the same version. At least ${minimum} students are required per group and question; smaller groups are hidden. This is not a diagnostic instrument or an expert validation result.`,
    };
  });
}
