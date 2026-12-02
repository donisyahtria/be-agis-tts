/**
 * TUJUAN: Bentuk pembaruan data sekolah yang diperbolehkan dari akun guru.
 * DIPANGGIL DARI: school.routes.js menjalankan schoolUpdate.parse(req.body).
 * TERHUBUNG KE: common.schema.js menyediakan aturan dasar; school.service.js memetakan field input ke database.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
import { revision, short, id, text, safeUrl, reminder } from './common.schema.js';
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
        done: z.boolean(),
      }),
    )
    .max(500),
  // Key 0–8 menunjuk sembilan topik panduan. Lampiran disimpan sebagai metadata dan tautan, bukan file upload.
  guideAttachments: z.record(
    z.string().regex(/^[0-8]$/),
    z
      .array(
        z.object({
          id,
          type: z.enum(['video', 'file', 'note']),
          title: short.min(1),
          url: safeUrl,
          note: text,
        }),
      )
      .max(50),
  ),
  guruReminders: z.array(reminder).max(300),
});
export { schoolUpdate };
