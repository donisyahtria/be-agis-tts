/** Guard produksi mencegah script migrasi produksi menyentuh DB lokal atau memakai template belum diisi. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProduction } from '../scripts/prepare-production.mjs';
const sample = {
  DATABASE_URL:
    'postgresql://app:synthetic-secret@ep-sample-pooler.example.com/app?sslmode=require',
  DIRECT_DATABASE_URL:
    'postgresql://app:synthetic-secret@ep-sample.example.com/app?sslmode=require',
  APP_ORIGIN: 'https://study.example.com',
  SEED_DEMO: 'false',
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'synthetic-admin-secret',
};
test('konfigurasi produksi menolak DB lokal, direct pooler, origin salah, demo dan placeholder', () => {
  assert.equal(validateProduction(sample).appOrigin, 'https://study.example.com');
  assert.throws(
    () =>
      validateProduction({
        ...sample,
        DIRECT_DATABASE_URL: 'postgresql://app:secret@127.0.0.1/app?sslmode=require',
      }),
    /lokal/,
  );
  assert.throws(
    () => validateProduction({ ...sample, DIRECT_DATABASE_URL: sample.DATABASE_URL }),
    /pooler/,
  );
  assert.throws(
    () => validateProduction({ ...sample, APP_ORIGIN: sample.APP_ORIGIN + '/' }),
    /origin HTTPS/,
  );
  assert.throws(() => validateProduction({ ...sample, SEED_DEMO: 'true' }), /false/);
  assert.throws(
    () => validateProduction({ ...sample, ADMIN_PASSWORD: 'REPLACE_WITH_A_PASSWORD' }),
    /placeholder/,
  );
  assert.throws(
    () =>
      validateProduction({
        ...sample,
        DIRECT_DATABASE_URL: sample.DIRECT_DATABASE_URL.replace('/app?', '/other?'),
      }),
    /yang sama/,
  );
});
