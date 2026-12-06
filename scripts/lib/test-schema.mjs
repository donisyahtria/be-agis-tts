/**
 * TUJUAN: Menyiapkan schema PostgreSQL acak agar integrasi/E2E tidak menyentuh tabel aplikasi.
 * DIPANGGIL DARI: tests/api.test.js dan scripts/prepare-e2e.mjs.
 * TERHUBUNG KE: TEST_DATABASE_URL (opsional) atau DATABASE_URL, Prisma Client, serta riwayat migrasi.
 * Pengguna PostgreSQL untuk tes harus boleh CREATE SCHEMA. Cleanup hanya menghapus schema yang dibuat fungsi ini.
 */
import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { PrismaClient } from '@prisma/client';

// Hanya muat process.env di sini. Objek konfigurasi aplikasi baru diimpor tes setelah env fixture ditetapkan.
loadEnv({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
const backendDirectory = fileURLToPath(new URL('../../', import.meta.url));
const prismaCli = join(
  dirname(createRequire(import.meta.url).resolve('prisma/package.json')),
  'build/index.js',
);

/** Buat schema unik, terapkan migrasi yang sama dengan aplikasi, lalu kembalikan URL dan fungsi cleanup. */
export async function createTestSchema() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Jalankan tes dari environment development/test.');
  let url;
  try {
    url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || '');
  } catch {
    throw new Error(
      'Isi DATABASE_URL atau TEST_DATABASE_URL PostgreSQL pada .env untuk menjalankan tes.',
    );
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol))
    throw new Error('Tes memakai PostgreSQL. Ganti URL database lama pada .env terlebih dahulu.');

  // Identifier hanya berasal dari PID dan random hex, bukan input/body pengguna.
  const name = `tts_test_${process.pid}_${randomBytes(8).toString('hex')}`;
  const admin = new PrismaClient({ datasourceUrl: url.toString() });
  let created = false;
  const cleanup = async () => {
    try {
      // Guard ini membatasi DROP CASCADE pada schema acak yang dibuat proses ini; public tidak dapat dipilih.
      if (created && /^tts_test_\d+_[a-f0-9]{16}$/.test(name)) {
        await admin.$executeRawUnsafe(`DROP SCHEMA "${name}" CASCADE`);
        created = false;
      }
    } finally {
      await admin.$disconnect();
    }
  };
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${name}"`);
    created = true;
    url.searchParams.set('schema', name);
    const databaseUrl = url.toString();
    // Migrasi diarahkan ke schema tes, bukan schema public dari URL utama.
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: backendDirectory,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'pipe',
    });
    return { name, databaseUrl, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
