/**
 * TUJUAN: Bentuk data belajar siswa dan nilai awal untuk akun baru/reset data.
 * DIPANGGIL DARI: student.routes.js memakai studentUpdate; auth/student service dan seed.js memakai emptyStudent().
 * TERHUBUNG KE: common.schema.js memeriksa task/reminder/teks; hasil valid disimpan pada kolom User.data.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
import { short, task, reminder, id, text, revision } from './common.schema.js';
// Selalu hasilkan objek/array baru agar akun baru atau reset data tidak berbagi referensi objek yang sama.
const emptyStudent = () => ({
  goal: '',
  plan: {},
  tasks: [],
  bkReminders: [],
  notes: [],
  refl: null,
  habit: null,
  focus: 0,
  distractions: [],
  environment: [],
});
// Data belajar yang diizinkan masuk ke User.data. z.object() membuang field tak didefinisikan di sini.
// outbox dari frontend tidak disimpan di JSON ini; pesan dikelola melalui tabel Message dan endpoint /messages.
const studentData = z.object({
  goal: short,
  // Key jadwal misalnya SenSore atau JumMalam; value adalah jenis aktivitas pada blok tersebut.
  plan: z.record(
    z.string().regex(/^(Sen|Sel|Rab|Kam|Jum)(Sore|Malam)$/),
    z.enum(['—', 'Belajar', 'Tugas', 'Istirahat']),
  ),
  tasks: z.array(task).max(500),
  bkReminders: z.array(reminder).max(100),
  notes: z
    .array(
      z.object({
        id,
        t: short.min(1),
        b: text.min(1),
        share: z.boolean(),
      }),
    )
    .max(300),
  // Refleksi memiliki tiga jawaban (a) dan izin berbagi (share). null berarti belum ada refleksi.
  refl: z
    .object({
      a: z.array(text).length(3),
      share: z.boolean(),
    })
    .nullable(),
  // Enam jawaban kebiasaan, masing-masing 1–4; null berarti belum diisi.
  habit: z.array(z.number().int().min(1).max(4)).length(6).nullable(),
  focus: z.number().int().min(0).max(1000000),
  distractions: z.array(short).max(5).default([]),
  environment: z.array(short).max(4).default([]),
});
// Bungkus data dengan revision. Service membandingkannya dengan revision User sebelum menyimpan.
const studentUpdate = z.object({
  revision,
  data: studentData,
});
export { emptyStudent, studentData, studentUpdate };
