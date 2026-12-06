/**
 * TUJUAN: Menjalankan backend khusus tes browser dengan schema PostgreSQL sementara.
 * DIPANGGIL DARI: npm run dev:e2e, di repo backend. Jalankan tes UI di repo frontend pada terminal lain.
 * TERHUBUNG KE: Prisma CLI membuat tabel, seed.js mengisi kelas, src/index.js melayani request.
 * Database pengguna dan .env tidak ditimpa. Admin tes membuat guru melalui API pengelolaan pengguna.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createTestSchema } from './lib/test-schema.mjs';

// Schema unik mencegah tes menghapus/mengubah tabel public milik aplikasi.
const testSchema = await createTestSchema();
console.log(`Schema PostgreSQL tes: ${testSchema.name}`);
const env = {
  ...process.env,
  DATABASE_URL: testSchema.databaseUrl,
  APP_ORIGIN: `http://localhost:${process.env.E2E_FRONTEND_PORT || 5173}`,
  SEED_DEMO: 'false',
  NODE_ENV: 'test',
  ADMIN_EMAIL: 'admin-e2e@example.com',
  ADMIN_PASSWORD: 'e2e-admin-only-123',
  ADMIN_NAME: 'Admin E2E',
  PORT: process.env.E2E_BACKEND_PORT || '3001',
};
try {
  // createTestSchema sudah menerapkan migrasi. Isi kelas/tips pada schema itu sebelum membuka server.
  execFileSync(process.execPath, ['prisma/seed.js'], { env, stdio: 'inherit' });
  execFileSync(process.execPath, ['scripts/create-admin.mjs'], { env, stdio: 'inherit' });
} catch (error) {
  await testSchema.cleanup();
  throw error;
}
const child = spawn(process.execPath, ['src/index.js'], { env, stdio: 'inherit' });
process.on('SIGINT', () => child.kill());
process.on('SIGTERM', () => child.kill());
// Terminal otomatis Windows dapat memakai "stop" agar child berhenti dan cleanup tetap sempat dijalankan.
process.stdin.on('data', (data) => {
  if (data.toString().trim() === 'stop') child.kill();
});
child.on('error', (error) => {
  console.error('Server tes gagal dijalankan:', error.message);
  finish(1);
});
child.on('exit', (code) => finish(code || 0));
let finishing;
/** Bersihkan schema sekali setelah proses API selesai, lalu izinkan proses script keluar. */
function finish(code) {
  process.stdin.pause();
  finishing ||= testSchema.cleanup().catch(() => {
    console.error('Schema tes belum berhasil dibersihkan.');
    process.exitCode = 1;
  });
  process.exitCode = code;
  return finishing;
}
