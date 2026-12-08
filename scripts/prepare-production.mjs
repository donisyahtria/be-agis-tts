/** Periksa database produksi secara eksplisit; --apply setup penuh, --migrate-only hanya menjalankan migrasi. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parse } from 'dotenv';

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);
export function validateProduction(input) {
  const db = (key) => {
    let url;
    try {
      url = new URL(input[key]);
    } catch {
      throw Error(`${key} harus berisi koneksi PostgreSQL produksi.`);
    }
    if (
      !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname ||
      !url.pathname.slice(1) ||
      !url.username ||
      !url.password
    )
      throw Error(`${key} belum lengkap.`);
    if (localHosts.has(url.hostname) || url.hostname.endsWith('.local'))
      throw Error(`${key} masih menunjuk database lokal.`);
    if (!['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode')))
      throw Error(`${key} memerlukan sslmode=require atau verifikasi SSL yang lebih ketat.`);
    if (/PASSWORD|YOUR_|REPLACE|DIRECT_HOST|POOLED_HOST/i.test(input[key]))
      throw Error(`${key} masih berisi placeholder.`);
    return url;
  };
  const pooled = db('DATABASE_URL'),
    direct = db('DIRECT_DATABASE_URL');
  if (direct.hostname.includes('-pooler'))
    throw Error('DIRECT_DATABASE_URL harus memakai koneksi direct, bukan pooler.');
  if (
    pooled.hostname.endsWith('.neon.tech') &&
    direct.hostname.endsWith('.neon.tech') &&
    pooled.hostname.replace('-pooler', '') !== direct.hostname
  )
    throw Error('Koneksi pooled/direct Neon harus berasal dari endpoint yang sama.');
  if (
    pooled.pathname !== direct.pathname ||
    (pooled.searchParams.get('schema') || 'public') !==
      (direct.searchParams.get('schema') || 'public')
  )
    throw Error('Koneksi pooled/direct harus menunjuk database dan schema yang sama.');
  let origin;
  try {
    origin = new URL(input.APP_ORIGIN);
  } catch {
    throw Error('APP_ORIGIN harus berisi origin HTTPS frontend.');
  }
  if (
    origin.protocol !== 'https:' ||
    origin.origin !== input.APP_ORIGIN ||
    localHosts.has(origin.hostname) ||
    origin.username ||
    origin.password ||
    /YOUR_|REPLACE/i.test(input.APP_ORIGIN)
  )
    throw Error('APP_ORIGIN harus origin HTTPS publik tanpa path/slash terakhir.');
  if (input.SEED_DEMO !== 'false') throw Error('SEED_DEMO harus false untuk produksi.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.ADMIN_EMAIL || ''))
    throw Error('Isi ADMIN_EMAIL produksi.');
  if (
    !input.ADMIN_PASSWORD ||
    input.ADMIN_PASSWORD.length < 12 ||
    /REPLACE|PASSWORD|GANTI_/i.test(input.ADMIN_PASSWORD)
  )
    throw Error('Isi ADMIN_PASSWORD produksi minimal 12 karakter, bukan placeholder.');
  return { appOrigin: origin.origin };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let stage = 'validasi';
  try {
    const args = process.argv.slice(2);
    if (args.some((a) => !['--apply', '--migrate-only'].includes(a)))
      throw Error(
        'Argumen tidak dikenal. Gunakan tanpa argumen untuk cek, --migrate-only untuk migrasi saja, atau --apply untuk setup lengkap.',
      );
    if (args.includes('--apply') && args.includes('--migrate-only'))
      throw Error('Pilih salah satu: --apply atau --migrate-only.');
    const root = fileURLToPath(new URL('../', import.meta.url));
    const input = parse(await readFile(root + '.env.production', 'utf8'));
    validateProduction(input);
    console.log('Konfigurasi produksi lolos validasi. Koneksi dan password tidak ditampilkan.');
    if (args.includes('--apply') || args.includes('--migrate-only')) {
      const migrateOnly = args.includes('--migrate-only');
      const env = {
        ...process.env,
        ...input,
        DATABASE_URL: input.DIRECT_DATABASE_URL,
        NODE_ENV: 'production',
        SEED_DEMO: 'false',
      };
      const steps = migrateOnly
        ? [['migrasi', ['node_modules/prisma/build/index.js', 'migrate', 'deploy']]]
        : [
            ['migrasi', ['node_modules/prisma/build/index.js', 'migrate', 'deploy']],
            ['seed', ['prisma/seed.js']],
            ['admin awal', ['scripts/create-admin.mjs']],
          ];
      for (const [name, command] of steps) {
        stage = name;
        execFileSync(process.execPath, command, { cwd: root, env, stdio: 'pipe' });
        console.log('Selesai:', name);
      }
      console.log(
        migrateOnly
          ? 'Migrasi selesai. Seed dan akun admin tidak dijalankan.'
          : 'Tabel, data awal dan admin siap. Deploy backend memakai DATABASE_URL pooled, lalu jalankan uji HTTPS frontend.',
      );
    } else
      console.log(
        'Belum terhubung/mengubah database. Migrasi saja: npm.cmd run production:prepare -- --migrate-only. Setup lengkap: npm.cmd run production:prepare -- --apply.',
      );
  } catch (error) {
    // Error eksekusi Prisma dapat mengandung detail koneksi; jangan mencetak pesan/stack child process.
    console.error(
      error.code === 'ENOENT'
        ? 'Siapkan .env.production dari .env.production.example terlebih dahulu.'
        : stage === 'validasi'
          ? error.message
          : `Tahap ${stage} gagal. Periksa koneksi/izin pada akun database; jangan membagikan URL atau password.`,
    );
    process.exitCode = 1;
  }
}
