/**
 * TUJUAN: Menyusun data awal aplikasi dan menyaringnya sesuai pengguna yang sedang login.
 * DIPANGGIL DARI: GET /api/state pada routes/index.js; frontend memakainya saat startup, login, dan Perbarui data.
 * TERHUBUNG KE: Prisma membaca User, Classroom, SchoolState, dan Message; publicUser() membatasi profil yang dikirim.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
import { prisma } from '../db/prisma.js';
import { httpError } from '../utils/errors.js';
import { publicUser } from '../utils/user.js';
/**
 * Ambil catatan/refleksi yang saat ini diizinkan siswa untuk dibagikan.
 * @param {Array<object>} users - Data User yang dibaca service di server.
 * @returns {Array<object>} Entri { id, from, text }; catatan pribadi tidak ikut.
 * Dipakai untuk respons siswa sendiri maupun untuk daftar refleksi yang dilihat guru.
 */
function sharedEntries(users) {
  return users.flatMap((user) => {
    const data = user.data;
    const from = `Tanpa nama (${user.cls})`;
    // Hanya ambil catatan yang share=true. field n.t = judul dan n.b = isi rangkuman.
    const entries = (data.notes || [])
      .filter((n) => n.share)
      .map((n) => ({
        id: `${user.id}-${n.id}`,
        from,
        text: `${n.t}: ${n.b}`,
      }));
    // Refleksi hanya ikut bila siswa menyalakan berbagi. Nama disamarkan; isi/kelas masih dapat mengenalkan identitas.
    if (data.refl?.share)
      entries.push({
        id: `${user.id}-reflection`,
        from,
        text: data.refl.a.filter(Boolean).join(' • '),
      });
    return entries;
  });
}
/**
 * Bangun respons GET /api/state: cabang pengunjung, siswa, atau guru.
 * @param {object|undefined} user - req.user dari attachSession(), bukan identitas dari request body.
 * @returns {Promise<object>} { user, db, revision, schoolRevision } untuk state frontend.
 * Penyaringan akses wajib dilakukan sebelum return, bukan hanya menyembunyikan menu di frontend.
 */
export async function getApplicationState(user) {
  // Kedua query ini independen, sehingga dibaca bersamaan dengan Promise.all().
  const [classes, school] = await Promise.all([
    prisma.classroom.findMany({
      orderBy: {
        name: 'asc',
      },
    }),
    prisma.schoolState.findUnique({
      where: {
        id: 'school',
      },
    }),
  ]);
  if (!school) throw httpError(503, 'Database belum disiapkan. Jalankan npm run db:setup.');
  const isTeacher = user?.role === 'guru';
  // Bentuk respons mengikuti state frontend, bukan salinan semua tabel database. Mulai dari data publik.
  const db = {
    classes: classes.map((c) => ({
      n: c.name,
      open: c.open,
      siswa: 0,
    })),
    content: isTeacher ? school.content : school.content.filter((t) => t.pub),
    guideAttachments: school.attachments,
    adminUnlocked: isTeacher,
    users: [],
    gurus: isTeacher ? [publicUser(user)] : [],
    students: {},
    inbox: [],
    shared: [],
    follow: isTeacher ? school.follow : [],
    guruReminders: isTeacher ? school.reminders : [],
  };
  // Cabang guru: jumlah siswa, kotak konsultasi, dan materi yang dibagikan untuk pendampingan.
  if (isTeacher) {
    const [groups, users, messages] = await Promise.all([
      prisma.user.groupBy({
        by: ['cls'],
        where: {
          role: 'siswa',
        },
        _count: true,
      }),
      prisma.user.findMany({
        where: {
          role: 'siswa',
        },
        // Data pribadi memang dibaca di server untuk memilih bagian yang dibagikan.
        // Objek User.data ini tidak dimasukkan mentah ke respons guru.
        select: {
          id: true,
          cls: true,
          data: true,
        },
      }),
      prisma.message.findMany({
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          student: {
            select: {
              name: true,
              cls: true,
            },
          },
        },
      }),
    ]);
    db.classes.forEach((c) => {
      c.siswa = groups.find((g) => g.cls === c.n)?._count || 0;
    });
    db.inbox = messages.map((m) => ({
      id: m.id,
      from: `${m.student.name} (${m.student.cls})`,
      topic: m.topic,
      text: m.text,
      status: m.status,
      reply: m.reply,
      revision: m.revision,
    }));
    // sharedEntries mengambil berbagi saat ini. sharedText pada Message adalah salinan refleksi saat pesan dikirim.
    db.shared = [
      ...sharedEntries(users),
      ...messages
        .filter((m) => m.sharedText)
        .map((m) => ({
          id: `message-${m.id}`,
          from: `${m.student.name} (${m.student.cls})`,
          text: m.sharedText,
        })),
    ];
    // Cabang siswa: hanya pesan milik user.id dan data belajar akun tersebut.
  } else if (user) {
    const messages = await prisma.message.findMany({
      where: {
        studentId: user.id,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    db.students[user.email] = {
      ...user.data,
      outbox: messages.map((m) => ({
        id: m.id,
        topic: m.topic,
        text: m.text,
        reply: m.reply,
      })),
    };
    db.shared = sharedEntries([user]);
  }
  // Bila user tidak ada, respons berisi kelas/tips terbit/lampiran publik.
  // db adalah objek JSON untuk frontend; namanya tidak berarti koneksi database. Dua revision punya pemilik berbeda.
  return {
    user: user ? publicUser(user) : null,
    db,
    revision: user?.revision ?? 0,
    schoolRevision: isTeacher ? school.revision : null,
  };
}
