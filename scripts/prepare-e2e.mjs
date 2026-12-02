/**
 * TUJUAN: Menjalankan backend khusus tes browser dengan SQLite sementara.
 * DIPANGGIL DARI: npm run dev:e2e, di repo backend. Jalankan tes UI di repo frontend pada terminal lain.
 * TERHUBUNG KE: Prisma CLI membuat tabel, seed.js mengisi kelas, src/index.js melayani request.
 * Database pengguna dan .env tidak ditimpa. Proses tes memakai kode undangan e2e-test-only.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { createRequire } from 'node:module';

// Nama berdasarkan PID menghindari pengosongan file tes milik proses lain.
const databasePath = resolve(`.tools/e2e-${process.pid}.db`);
mkdirSync(dirname(databasePath), { recursive: true });
writeFileSync(databasePath, '', { flag: 'wx' });
const env = {
  ...process.env,
  DATABASE_URL: `file:${databasePath.replaceAll('\\', '/')}`,
  APP_ORIGIN: 'http://localhost:5173',
  TEACHER_INVITE_CODE: 'e2e-test-only',
  SEED_DEMO: 'false',
  NODE_ENV: 'test',
  PORT: '3001',
};
const prismaCli = join(
  dirname(createRequire(import.meta.url).resolve('prisma/package.json')),
  'build/index.js',
);
const cleanup = () => {
  for (const suffix of ['', '-journal', '-wal', '-shm'])
    rmSync(databasePath + suffix, { force: true });
};
try {
  // Client SQLite harus dihasilkan lewat npm run generate sebelum menjalankan tes ini.
  execFileSync(process.execPath, [prismaCli, 'db', 'push', '--skip-generate'], {
    env,
    stdio: 'inherit',
  });
  execFileSync(process.execPath, ['prisma/seed.js'], { env, stdio: 'inherit' });
} catch (error) {
  cleanup();
  throw error;
}
const child = spawn(process.execPath, ['src/index.js'], { env, stdio: 'inherit' });
process.on('SIGINT', () => child.kill());
process.on('SIGTERM', () => child.kill());
child.on('error', (error) => {
  cleanup();
  throw error;
});
child.on('exit', (code) => {
  cleanup();
  process.exitCode = code || 0;
});
