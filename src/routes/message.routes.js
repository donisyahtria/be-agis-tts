/**
 * TUJUAN: Endpoint pengiriman konsultasi siswa dan pembaruan pesan oleh guru.
 * DIPANGGIL DARI: routes/index.js memasang router pada /api/messages.
 * TERHUBUNG KE: Middleware memeriksa peran; message.schema.js memeriksa input; message.service.js mengurus tabel Message.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { Router } from 'express';
import { signedIn, studentOnly, teacherOnly } from '../middleware/session.js';
import { messageInput, replyInput } from '../validations/message.schema.js';
import { sendMessage, updateMessage } from '../services/message.service.js';
const router = Router();
// POST /api/messages: siswa mengirim tujuan guru BK, id, topic, text, dan pilihan berbagi refleksi.
// Pesan baru mendapat 201; pengulangan pesan yang sama mendapat 200 agar retry tidak menggandakan data.
router.post('/', signedIn, studentOnly, async (req, res) => {
  const result = await sendMessage(req.user, messageInput.parse(req.body));
  res.status(result.created ? 201 : 200).json({
    ok: true,
  });
});
// PATCH /api/messages/:id: guru memperbarui reply/status dengan revision yang sedang dilihat.
// req.params.id berasal dari URL; validasi replyInput memeriksa body, bukan parameter URL.
router.patch('/:id', signedIn, teacherOnly, async (req, res) => {
  await updateMessage(req.user, req.params.id, replyInput.parse(req.body));
  res.json({
    ok: true,
  });
});
export default router;
