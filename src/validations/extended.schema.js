/** Validasi API baru; field sekolah/pemilik dari session tidak boleh dipilih siswa lewat body. */
import { z } from 'zod';
import { date, time, safeUrl, revision } from './common.schema.js';
export const string = z.string().trim();
const name = string.min(2).max(200),
  key = string.min(1).max(100);
export const kind = z.enum(['habit', 'reflection']);
export const schoolCreate = z.object({
  name,
  code: string
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/),
  address: string.max(500).default(''),
  timezone: z.enum(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']).default('Asia/Jakarta'),
});
export const schoolPatch = schoolCreate
  .partial()
  .extend({
    address: string.max(500).optional(),
    timezone: z.enum(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']).optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
export const userCreate = z.object({
  name,
  email: z
    .email()
    .max(200)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(6).max(128),
  role: z.enum(['siswa', 'guru', 'admin']),
  schoolId: string.max(100).default(''),
  cls: string.max(100).default(''),
  nip: string.max(100).default(''),
});
export const userPatch = userCreate
  .partial()
  .extend({
    schoolId: string.max(100).optional(),
    cls: string.max(100).optional(),
    nip: string.max(100).optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
export const filters = z.object({
  schoolId: string.max(100).optional(),
  search: string.max(200).optional(),
  role: z.enum(['siswa', 'guru', 'admin']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  from: date.optional(),
  to: date.optional(),
  action: string.max(200).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  classroom: string.max(100).optional(),
});
export const questionCreate = z.object({
  kind,
  textId: string.min(1).max(500),
  textEn: string.min(1).max(500),
  order: z.number().int().min(1).max(100),
});
export const questionPatch = questionCreate
  .partial()
  .extend({ active: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0);
export const answerInput = z.object({
  version: z.number().int().min(1),
  revision: revision.default(0),
  answers: z
    .array(
      z.object({
        questionId: key,
        value: z.union([z.number().int().min(1).max(4), string.max(5000)]),
      }),
    )
    .min(1)
    .max(100),
  share: z.boolean(),
  allowAggregate: z.boolean(),
});
export const goalCreate = z.object({ date, text: string.min(1).max(300) });
export const goalPatch = goalCreate
  .partial()
  .extend({ done: z.boolean().optional(), revision })
  .refine((v) => Object.keys(v).some((k) => k !== 'revision'));
export const evaluation = z.object({
  worked: string.min(1).max(1000),
  obstacle: string.max(1000).default(''),
  next: string.min(1).max(1000),
  revision: revision.default(0),
});
export const blockCreate = z
  .object({
    day: z.number().int().min(1).max(7),
    start: time,
    end: time,
    activity: z.enum(['study', 'task', 'break', 'other']),
    text: string.min(1).max(300),
  })
  .refine((v) => v.start < v.end, 'Jam selesai harus setelah jam mulai.');
export const blockPatch = z
  .object({
    day: z.number().int().min(1).max(7).optional(),
    start: time.optional(),
    end: time.optional(),
    activity: z.enum(['study', 'task', 'break', 'other']).optional(),
    text: string.min(1).max(300).optional(),
    revision,
  })
  .refine((v) => Object.keys(v).some((k) => k !== 'revision'));
export const deleteRevision = z.object({ revision: z.coerce.number().int().nonnegative() });
export const appointmentCreate = z.object({
  studentId: key.optional(),
  teacherId: key.optional(),
  topic: string.min(1).max(300),
  date,
  time,
  meetingUrl: safeUrl.default(''),
});
export const appointmentPatch = z
  .object({
    topic: string.min(1).max(300).optional(),
    date: date.optional(),
    time: time.optional(),
    meetingUrl: safeUrl.optional(),
    status: z.enum(['pending', 'confirmed', 'completed', 'cancelled']).optional(),
    revision,
  })
  .refine((v) => Object.keys(v).some((k) => k !== 'revision'));
export const productCheck = z.object({
  status: z.enum(['not_checked', 'passed', 'failed']),
  note: string.min(1).max(2000),
});
export const productIds = new Set([
  'roles',
  'schools',
  'privacy',
  'learning',
  'counseling',
  'questions',
  'reports',
  'audit',
  'language',
]);
