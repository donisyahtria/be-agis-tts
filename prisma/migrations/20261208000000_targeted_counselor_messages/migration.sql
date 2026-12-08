-- Simpan guru BK tujuan pada pesan konsultasi. Pesan lama tetap terlihat oleh semua guru BK.
ALTER TABLE "Message" ADD COLUMN "recipientId" TEXT;

CREATE INDEX "Message_schoolId_recipientId_createdAt_idx"
ON "Message"("schoolId", "recipientId", "createdAt");

ALTER TABLE "Message"
ADD CONSTRAINT "Message_recipientId_fkey"
FOREIGN KEY ("recipientId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
