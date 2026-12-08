-- Tambahkan tingkat kelas SMA umum yang belum tersedia pada setiap sekolah.
-- ON CONFLICT mempertahankan kelas dan status buka/tutup yang sudah dikelola sekolah.
INSERT INTO "Classroom" ("schoolId", "name", "open")
SELECT school."id", class_level."name", true
FROM "School" AS school
CROSS JOIN (VALUES ('X'), ('XI'), ('XII')) AS class_level("name")
ON CONFLICT ("schoolId", "name") DO NOTHING;
