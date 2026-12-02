/**
 * TUJUAN: Memilih field profil yang boleh dimasukkan ke respons API.
 * DIPANGGIL DARI: auth.routes.js, account.routes.js, dan state.service.js.
 * TERHUBUNG KE: Menerima User dari Prisma; hasilnya hanya role, name, email, cls, dan school.
 *
 * Panduan urutan baca: docs/alur-backend.md (dari root repo ini).
 */
/**
 * Bentuk profil untuk frontend; data, revision, passwordHash, dan ID internal tidak disertakan.
 * Aturan ini dipakai bersama oleh respons daftar/login, pengaturan akun, dan GET /api/state.
 */
export const publicUser = (user) => ({
  role: user.role,
  name: user.name,
  email: user.email,
  cls: user.cls,
  school: user.school,
});
