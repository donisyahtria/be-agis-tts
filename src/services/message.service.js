/**
 * TUJUAN: Menyimpan konsultasi siswa serta balasan/status dari guru.
 * DIPANGGIL DARI: message.routes.js setelah session, peran, dan message.schema.js diperiksa.
 * TERHUBUNG KE: Prisma model Message; data refleksi diambil dari user yang sudah dikenali server.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
/**
 * Buat konsultasi milik siswa, atau kenali retry pesan yang sama.
 * @param {object} user - User siswa dari session; user.data menyediakan refleksi jika diminta.
 * @param {object} input - ID pesan, topik, teks, dan shareReflection yang sudah divalidasi.
 * @returns {Promise<{created: boolean}>} Route memilih 201 untuk baru dan 200 untuk retry.
 */
export async function sendMessage(user, input) {
  const existing = await prisma.message.findUnique({
    where: {
      id: input.id,
    },
  });
  // ID pesan berasal dari frontend. Jika request yang sama diulang setelah gangguan jaringan, jangan buat pesan kedua.
  if (existing) {
    if (
      existing.studentId !== user.id ||
      existing.topic !== input.topic ||
      existing.text !== input.text
    )
      throw httpError(409, 'ID pesan sudah digunakan. Kirim ulang pesan.');
    // Hanya pemilik, topik, dan isi yang cocok yang dianggap retry; benturan ID dengan pesan berbeda ditolak.
    return {
      created: false,
    };
  }
  await prisma.message.create({
    data: {
      id: input.id,
      // Pemilik diambil dari session, bukan ID siswa yang dikirim klien.
      studentId: user.id,
      topic: input.topic,
      text: input.text,
      // Simpan salinan dari refleksi di database milik pengguna saat request ini diterima.
      // Menarik berbagi refleksi utama kemudian tidak mengubah salinan yang sudah dilampirkan ke pesan.
      sharedText: input.shareReflection
        ? (user.data.refl?.a || []).filter(Boolean).join(' • ')
        : '',
    },
  });
  return {
    created: true,
  };
}
/**
 * Guru mengubah reply/status pada satu Message, dengan pemeriksaan revision.
 * @param {string} messageId - req.params.id dari URL.
 * @param {object} input - { revision, reply, status } hasil replyInput.parse().
 * Pembatasan peran sudah dilakukan message.routes.js; fungsi ini menjalankan pembaruan database.
 */
export async function updateMessage(messageId, input) {
  // ID memilih pesan; revision memastikan guru tidak membalas versi yang sudah diperbarui pengguna lain.
  const result = await prisma.message.updateMany({
    where: {
      id: messageId,
      revision: input.revision,
    },
    data: {
      reply: input.reply,
      status: input.status,
      revision: {
        increment: 1,
      },
    },
  });
  if (!result.count) throw httpError(409, 'Pesan sudah diperbarui. Muat ulang kotak masuk.');
}
