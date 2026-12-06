/**
 * TUJUAN: Bentuk pembaruan data sekolah yang diperbolehkan dari akun guru.
 * DIPANGGIL DARI: school.routes.js menjalankan schoolUpdate.parse(req.body).
 * TERHUBUNG KE: common.schema.js menyediakan aturan dasar; school.service.js memetakan field input ke database.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
import { revision, short, id, text, reminder } from './common.schema.js';
import { guideAttachments } from './materials.schema.js';
// Seluruh payload pembaruan sekolah dikirim bersama revision SchoolState.
const schoolUpdate = z.object({
  revision,
  // n=nama kelas, open=pendaftaran dibuka. Nama ganda ditolak tanpa membedakan huruf besar/kecil.
  classes: z
    .array(
      z.object({
        n: short.min(1),
        open: z.boolean(),
      }),
    )
    .min(1)
    .max(100)
    .refine((classes) => new Set(classes.map((c) => c.n.toLowerCase())).size === classes.length),
  // Tips guru: t=judul, b=isi, pub=terbit. Pengunjung/siswa hanya mendapat tips yang pub=true.
  content: z
    .array(
      z.object({
        id,
        t: short.min(1),
        b: text,
        pub: z.boolean(),
      }),
    )
    .max(200),
  // Daftar tindak lanjut guru; done menandai tindak lanjut yang sudah selesai.
  follow: z
    .array(
      z.object({
        id,
        text: text.min(1),
        sourceKey: z.string().max(250).optional(),
        done: z.boolean(),
      }),
    )
    .max(500),
  // Kompatibilitas frontend lama: salinan identik boleh dikirim, perubahan ditolak service.
  // Frontend baru tidak mengirim field ini; lampiran hanya ditulis melalui endpoint admin.
  guideAttachments: guideAttachments.optional(),
  guruReminders: z.array(reminder).max(300),
});
export { schoolUpdate };
