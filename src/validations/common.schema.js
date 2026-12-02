/**
 * TUJUAN: Aturan Zod yang dipakai ulang oleh skema input domain.
 * DIPANGGIL DARI: Berkas *.schema.js lain di folder validations/.
 * TERHUBUNG KE: zod membatasi tipe, panjang, format tanggal/jam, ID, pengingat, tugas, dan URL.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
// Aturan ini belum mewajibkan teks terisi. Pemanggil menambahkan .min(1) atau .min(2) jika diperlukan.
const short = z.string().trim().max(200);
const text = z.string().trim().max(10000);
// ID tugas/catatan berupa angka aman JavaScript. Ini berbeda dari User.id (cuid) dan Message.id (string).
const id = z.number().int().positive().safe();
// Tanggal memakai YYYY-MM-DD; jam memakai HH:mm 24 jam. Nilai ini belum menyimpan zona waktu.
const date = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
// Nomor versi untuk mendeteksi pembaruan bersamaan, bukan jumlah tugas atau nilai pencapaian.
const revision = z.number().int().nonnegative();
// Bentuk pengingat BK. fired berarti browser sudah menandai pengingat itu berbunyi.
const reminder = z.object({
  id,
  topic: short.min(1),
  day: short,
  date,
  time,
  fired: z.boolean(),
  student: short.optional(),
});
// Bentuk tugas: t=judul, imp=penting, urg=mendesak, done=selesai, remind=aktifkan pengingat.
const task = z.object({
  id,
  t: short.min(1),
  imp: z.number().int().min(0).max(1),
  urg: z.number().int().min(0).max(1),
  done: z.boolean(),
  day: short,
  date,
  time,
  remind: z.boolean(),
  fired: z.boolean(),
});
// Izinkan URL http/https atau string kosong. Aturan ini memeriksa format/protokol, bukan mengunjungi atau menilai situs tujuan.
const safeUrl = z
  .string()
  .max(2000)
  .refine((value) => {
    if (!value) return true;
    try {
      return ['https:', 'http:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, 'Tautan harus berupa URL http atau https.');
export { short, text, id, date, time, revision, reminder, task, safeUrl };
