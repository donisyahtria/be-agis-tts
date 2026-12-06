/**
 * TUJUAN: Memilih field profil yang boleh dimasukkan ke respons API.
 * DIPANGGIL DARI: auth.routes.js, account.routes.js, dan state.service.js.
 * TERHUBUNG KE: Menerima User dari Prisma; hanya identitas/profil publik akun sendiri yang dikembalikan.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
/**
 * Bentuk profil untuk frontend; data belajar dan passwordHash tidak disertakan. ID dipakai referensi resource milik akun.
 * Aturan ini dipakai bersama oleh respons daftar/login, pengaturan akun, dan GET /api/state.
 */
export const publicUser = (user) => ({
  id: user.id,
  schoolId: user.schoolId,
  nip: user.nip,
  role: user.role,
  name: user.name,
  email: user.email,
  cls: user.cls,
  school: user.schoolRecord?.name || user.school,
});
