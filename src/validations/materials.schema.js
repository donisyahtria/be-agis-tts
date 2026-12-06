/** Metadata materi per topik (0–8). File tetap berupa URL, bukan upload biner. */
import { z } from 'zod';
import { id, short, text, safeUrl, revision } from './common.schema.js';

export const guideAttachments = z.record(
  z.string().regex(/^[0-8]$/),
  z
    .array(
      z.object({
        id,
        type: z.enum(['video', 'file', 'note']),
        title: short.min(1),
        url: safeUrl,
        note: text,
      }),
    )
    .max(50),
);

/** Admin mengirim snapshot dengan revisi agar tidak menimpa perubahan sekolah dari tab lain. */
export const materialsUpdate = z.object({
  revision,
  guideAttachments: guideAttachments.refine(
    (topics) =>
      Object.values(topics).every(
        (items) =>
          new Set(items.map((item) => item.id)).size === items.length &&
          items.every((item) => item.type === 'note' || Boolean(item.url)),
      ),
    'ID lampiran harus unik per topik dan dokumen/video memerlukan tautan.',
  ),
});
