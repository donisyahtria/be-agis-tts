/**
 * TUJUAN: Bentuk pesan baru siswa dan pembaruan balasan/status oleh guru.
 * DIPANGGIL DARI: message.routes.js memakai messageInput atau replyInput.
 * TERHUBUNG KE: common.schema.js menyediakan aturan teks/revision; message.service.js menerima hasil validasi.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { z } from 'zod';
import { short, text, revision } from './common.schema.js';
// ID string dari frontend membantu mengenali pengiriman ulang. Ini berbeda dari ID angka tugas/catatan.
const messageInput = z.object({
  id: z.string().regex(/^\d{10,16}$/),
  recipientId: z.string().min(1).max(100).optional(),
  topic: short.min(1),
  text: text.min(1),
  // Boolean ini meminta server mengambil refleksi milik session, bukan menerima teks refleksi bebas dari klien.
  shareReflection: z.boolean().default(false),
});
// Balasan dan perubahan status memakai revisi Message yang terakhir dibaca guru.
const replyInput = z.object({
  revision,
  reply: text,
  status: z.enum(['Baru', 'Diproses', 'Selesai']),
});
export { messageInput, replyInput };
