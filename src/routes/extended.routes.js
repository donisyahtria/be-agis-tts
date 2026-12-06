/** Endpoint tahap PDF. Route menetapkan peran dan parse input, service menangani akses data dan transaksi. */
import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { signedIn, studentOnly, teacherOnly, adminOnly } from '../middleware/session.js';
import * as s from '../validations/extended.schema.js';
import { date } from '../validations/common.schema.js';
import * as questions from '../services/questions.service.js';
import * as study from '../services/learning.service.js';
import * as bk from '../services/appointments.service.js';
import * as admin from '../services/admin.service.js';
import * as materials from '../services/materials.service.js';
import { materialsUpdate } from '../validations/materials.schema.js';
import { audit } from '../utils/domain.js';
import { httpError } from '../utils/errors.js';
import { reportWorkbook } from '../utils/xlsx.js';
const router = Router();
// Query kosong dari filter tanggal browser berarti belum memilih filter, bukan tanggal invalid.
const filters = (req) =>
  s.filters.parse(Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== '')));
router.get('/public/schools', async (req, res) =>
  res.json({
    items: await prisma.school.findMany({
      where: { active: true },
      select: {
        id: true,
        name: true,
        classes: { select: { name: true, open: true }, orderBy: { name: 'asc' } },
      },
      orderBy: { name: 'asc' },
    }),
  }),
);
router.get('/questionnaires', signedIn, studentOnly, async (req, res) =>
  res.json(await questions.questionnaire(req.user, s.kind.parse(req.query.kind))),
);
router.put('/student/questionnaires/:kind', signedIn, studentOnly, async (req, res) =>
  res.json(
    await questions.saveAnswers(
      req.user,
      s.kind.parse(req.params.kind),
      s.answerInput.parse(req.body),
    ),
  ),
);
router.get('/teacher/questions', signedIn, teacherOnly, async (req, res) =>
  res.json({ items: await questions.teacherQuestions(req.user, s.kind.parse(req.query.kind)) }),
);
router.post('/teacher/questions', signedIn, teacherOnly, async (req, res) =>
  res
    .status(201)
    .json(await questions.changeQuestion(req.user, null, s.questionCreate.parse(req.body))),
);
router.patch('/teacher/questions/:id', signedIn, teacherOnly, async (req, res) =>
  res.json(
    await questions.changeQuestion(req.user, req.params.id, s.questionPatch.parse(req.body)),
  ),
);
router.get('/teacher/needs', signedIn, teacherOnly, async (req, res) =>
  res.json(await questions.classNeeds(req.user, filters(req))),
);
router.get('/student/learning', signedIn, studentOnly, async (req, res) =>
  res.json(await study.learning(req.user)),
);
for (const [path, model, create, patch] of [
  ['goals', 'dailyGoal', s.goalCreate, s.goalPatch],
  ['schedule-blocks', 'scheduleBlock', s.blockCreate, s.blockPatch],
]) {
  router.post('/student/' + path, signedIn, studentOnly, async (req, res) =>
    res.status(201).json(await study.changeLearning(req.user, model, null, create.parse(req.body))),
  );
  router.patch('/student/' + path + '/:id', signedIn, studentOnly, async (req, res) =>
    res.json(await study.changeLearning(req.user, model, req.params.id, patch.parse(req.body))),
  );
  router.delete('/student/' + path + '/:id', signedIn, studentOnly, async (req, res) =>
    res.json(
      await study.changeLearning(
        req.user,
        model,
        req.params.id,
        s.deleteRevision.parse(req.query),
        true,
      ),
    ),
  );
}
router.put('/student/evaluations/:date', signedIn, studentOnly, async (req, res) =>
  res.json(
    await study.saveEvaluation(req.user, date.parse(req.params.date), s.evaluation.parse(req.body)),
  ),
);
router.get('/student/privacy', signedIn, studentOnly, async (req, res) => {
  const records = await prisma.consentRecord.findMany({
    where: { userId: req.user.id },
    orderBy: { recordedAt: 'desc' },
    take: 100,
  });
  res.json({
    consents: records.map(({ purpose, ...r }) => ({
      ...r,
      purposeId: purpose,
      purposeEn: purpose,
    })),
    deleteScopeDescription:
      'Menghapus data belajar, jawaban, pesan beserta lampirannya, janji BK, serta tindak lanjut yang tertaut otomatis. Salinan manual guru atau salinan di luar aplikasi tidak dapat ditarik otomatis.',
    deleteScopeDescriptionEn:
      'Deletes study data, answers, messages and attachments, appointments, and automatically linked follow-ups. Manual counselor copies and copies outside the app cannot be withdrawn automatically.',
  });
});
router.use('/appointments', signedIn, (req, res, next) =>
  next(
    ['siswa', 'guru'].includes(req.user.role)
      ? undefined
      : httpError(403, 'Janji hanya untuk peserta siswa/guru.'),
  ),
);
router.get('/appointments', async (req, res) => res.json(await bk.appointments(req.user)));
router.post('/appointments', async (req, res) =>
  res
    .status(201)
    .json(await bk.changeAppointment(req.user, null, s.appointmentCreate.parse(req.body))),
);
router.patch('/appointments/:id', async (req, res) =>
  res.json(await bk.changeAppointment(req.user, req.params.id, s.appointmentPatch.parse(req.body))),
);
router.use('/admin', signedIn, adminOnly);
router.get('/admin/materials/:schoolId', async (req, res) =>
  res.json(await materials.materials(s.string.min(1).max(100).parse(req.params.schoolId))),
);
router.put('/admin/materials/:schoolId', async (req, res) =>
  res.json(
    await materials.updateMaterials(
      req.user,
      s.string.min(1).max(100).parse(req.params.schoolId),
      materialsUpdate.parse(req.body),
    ),
  ),
);
router.get('/admin/schools', async (req, res) => res.json({ items: await admin.adminSchools() }));
router.post('/admin/schools', async (req, res) =>
  res.status(201).json(await admin.changeSchool(req.user, null, s.schoolCreate.parse(req.body))),
);
router.patch('/admin/schools/:id', async (req, res) =>
  res.json(await admin.changeSchool(req.user, req.params.id, s.schoolPatch.parse(req.body))),
);
router.get('/admin/users', async (req, res) => res.json(await admin.adminUsers(filters(req))));
router.post('/admin/users', async (req, res) =>
  res.status(201).json(await admin.changeUser(req.user, null, s.userCreate.parse(req.body))),
);
router.patch('/admin/users/:id', async (req, res) =>
  res.json(await admin.changeUser(req.user, req.params.id, s.userPatch.parse(req.body))),
);
router.get('/admin/summary', async (req, res) => res.json(await admin.summary(filters(req))));
router.get('/admin/reports', async (req, res) =>
  res.json({ items: await admin.reports(filters(req)) }),
);
router.get('/admin/reports/export', async (req, res) => {
  const rows = await admin.reports(filters(req));
  await audit(
    prisma,
    req.user,
    'report.export',
    'Report',
    'school-summary',
    null,
    'Ekspor jumlah konsultasi terfilter; tanpa isi pesan.',
  );
  res
    .set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="rekap-bk.xlsx"',
    })
    .send(reportWorkbook(rows));
});
router.get('/admin/audit', async (req, res) => res.json(await admin.auditList(filters(req))));
router.get('/admin/product-checks', async (req, res) =>
  res.json({ items: await prisma.productCheck.findMany({ orderBy: { id: 'asc' } }) }),
);
router.put('/admin/product-checks/:id', async (req, res) => {
  if (!s.productIds.has(req.params.id)) throw httpError(404, 'Item pemeriksaan tidak ditemukan.');
  const data = s.productCheck.parse(req.body);
  const result = await prisma.$transaction(async (tx) => {
    const result = await tx.productCheck.upsert({
      where: { id: req.params.id },
      create: { id: req.params.id, ...data, actorId: req.user.id },
      update: { ...data, actorId: req.user.id, checkedAt: new Date() },
    });
    await audit(tx, req.user, 'product-check.update', 'ProductCheck', result.id, null);
    return result;
  });
  res.json(result);
});
export default router;
