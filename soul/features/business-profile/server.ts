import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  businessChangesSchema,
  businessFieldPaths,
  businessProfileNote,
  businessProfileSchema,
  businessSections,
  businessFields,
  photoAlbumSchema,
  photoCaptionMax,
  photoMaxBytes,
  photoMaxCount,
  sniffImage,
  type PhotoAlbum,
  type BusinessProfile,
  type FieldPath,
  type FieldSource,
} from '../shared/business-profile.ts';
import type { MemoryService } from './memory.ts';
import { archive, locate, unsafe } from './memory-tree.ts';
import { afterCommit, transaction } from './transaction.ts';

export type PhotoInfo = {
  id: string;
  caption: string;
  album: PhotoAlbum;
  mimeType: string;
  bytes: number;
  addedBy: 'owner' | 'agent';
  sourceUrl: string | null;
  position: number;
  createdAt: string;
};

type Changes = z.infer<typeof businessChangesSchema>;
type Failure = Error & { statusCode: number; notRun: true };
export type MemoryNoteOutcome = 'saved' | 'skipped' | 'failed';

const fail = (statusCode: number, message: string): Failure =>
  Object.assign(new Error(message), { statusCode, notRun: true as const });

export const safeBusinessNote = (profile: BusinessProfile) =>
  businessProfileNote(profile, (value) => !unsafe(value));

const captionSchema = z.string().trim().max(photoCaptionMax);

export const photoEditSchema = z
  .strictObject({ caption: captionSchema.optional(), album: photoAlbumSchema.optional() })
  .refine((edit) => edit.caption !== undefined || edit.album !== undefined, {
    message: 'Name a caption or an album to change.',
  });

const photoOrderSchema = z.strictObject({ ids: z.array(z.uuid()).max(photoMaxCount) });

function emptyProfile(): BusinessProfile {
  return Object.fromEntries(
    businessSections.map((section) => [
      section,
      Object.fromEntries(businessFields[section].map((field) => [field.key, null])),
    ]),
  ) as BusinessProfile;
}

function photoInfo(row: Record<string, unknown>): PhotoInfo {
  return {
    id: row.id as string,
    caption: row.caption as string,
    album: photoAlbumSchema.catch('other').parse(row.album),
    mimeType: row.mime_type as string,
    bytes: row.bytes as number,
    addedBy: row.added_by as 'owner' | 'agent',
    sourceUrl: (row.source_url as string | null) ?? null,
    position: row.position as number,
    createdAt: (row.created_at as Date).toISOString(),
  };
}

const photoColumns =
  'id, caption, album, mime_type, bytes, added_by, source_url, position, created_at';

export function createBusinessProfile(options: {
  pool: Pool;
  ownerId: string;
  memory: Pick<MemoryService, 'edit' | 'enabled' | 'restate'>;
}) {
  const { pool, ownerId, memory } = options;

  const within = <T>(client: PoolClient | undefined, write: (client: PoolClient) => Promise<T>) =>
    client ? write(client) : transaction(write, pool);

  async function initialize() {
    await pool.query(`CREATE TABLE IF NOT EXISTS business_profiles (
      owner_id text PRIMARY KEY,
      profile jsonb NOT NULL,
      sources jsonb NOT NULL,
      revision uuid NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS business_photos (
      owner_id text NOT NULL,
      id uuid NOT NULL,
      caption text NOT NULL DEFAULT '',
      mime_type text NOT NULL,
      bytes int NOT NULL,
      added_by text NOT NULL CHECK (added_by IN ('owner','agent')),
      source_url text,
      position int NOT NULL,
      data bytea NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_id, id)
    )`);
    await pool.query(
      `ALTER TABLE business_photos ADD COLUMN IF NOT EXISTS album text NOT NULL DEFAULT 'other'`,
    );
  }

  async function read() {
    const { rows } = await pool.query(
      'SELECT profile, sources, revision FROM business_profiles WHERE owner_id = $1',
      [ownerId],
    );
    const photos = await pool.query(
      `SELECT ${photoColumns} FROM business_photos WHERE owner_id = $1 ORDER BY position, created_at`,
      [ownerId],
    );
    const row = rows[0];
    return {
      profile: (row?.profile as BusinessProfile | undefined) ?? emptyProfile(),
      sources: (row?.sources ?? {}) as Record<FieldPath, FieldSource>,
      revision: (row?.revision as string | undefined) ?? null,
      photos: photos.rows.map(photoInfo),
    };
  }

  async function save(
    changes: Changes,
    by: 'owner' | 'agent',
    saveOptions: { expectedRevision: string | null; urls?: Partial<Record<FieldPath, string>> },
    client?: PoolClient,
  ): Promise<{ revision: string; memoryNote?: MemoryNoteOutcome }> {
    const parsed = businessChangesSchema.parse(changes);
    const revision = randomUUID();
    await within(client, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`business:${ownerId}`]);
      const { rows } = await client.query(
        'SELECT profile, sources, revision FROM business_profiles WHERE owner_id = $1',
        [ownerId],
      );
      const current = (rows[0]?.revision as string | undefined) ?? null;
      if (current !== saveOptions.expectedRevision)
        throw fail(
          409,
          'The business profile changed since you opened it. Reload it and apply your edit again.',
        );
      const next = (rows[0]?.profile as BusinessProfile | undefined) ?? emptyProfile();
      const sources = { ...(rows[0]?.sources ?? {}) } as Record<string, FieldSource>;
      const at = new Date().toISOString();
      for (const path of businessFieldPaths) {
        if (!(path in parsed)) continue;
        const [section, key] = path.split('.') as [string, string];
        const value = parsed[path]?.trim() || null;
        next[section]![key] = value;
        const url = saveOptions.urls?.[path];
        if (value === null) delete sources[path];
        else sources[path] = { by, at, ...(url ? { url } : {}) };
      }
      const valid = businessProfileSchema.parse(next);
      await client.query(
        `INSERT INTO business_profiles (owner_id, profile, sources, revision, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (owner_id) DO UPDATE
           SET profile = $2, sources = $3, revision = $4, updated_at = now()`,
        [ownerId, JSON.stringify(valid), JSON.stringify(sources), revision],
      );
    });
    if (!client) return { revision, memoryNote: await restateNote() };
    afterCommit(client, () => void restateNote());
    return { revision };
  }

  async function restateNote(): Promise<MemoryNoteOutcome> {
    try {
      if (!(await memory.enabled())) return 'skipped';
      const { rows } = await pool.query(
        'SELECT profile FROM business_profiles WHERE owner_id = $1',
        [ownerId],
      );
      const note = safeBusinessNote(
        (rows[0]?.profile as BusinessProfile | undefined) ?? emptyProfile(),
      );
      if (note) await memory.restate([{ area: 'about', slug: 'business', text: note }]);
      else
        await memory.edit((tree) => {
          const previous = locate(tree, 'about/business');
          if (previous) archive(tree, previous, 'superseded', new Date().toISOString());
        });
      return 'saved';
    } catch {
      return 'failed';
    }
  }

  async function addPhoto(
    bytes: Uint8Array,
    input: { caption?: string; album?: PhotoAlbum; by: 'owner' | 'agent'; sourceUrl?: string },
    client?: PoolClient,
  ) {
    const mimeType = sniffImage(bytes);
    if (!mimeType)
      throw fail(
        415,
        'That file isn’t a JPEG, PNG or WebP image. Choose a photo in one of those formats.',
      );
    if (bytes.byteLength > photoMaxBytes)
      throw fail(
        413,
        `That photo is larger than ${photoMaxBytes / 1024 / 1024} MB. Choose a smaller photo.`,
      );
    const caption = captionSchema.parse(input.caption ?? '');
    const album = photoAlbumSchema.parse(input.album ?? 'other');
    const id = randomUUID();
    return within(client, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`business:${ownerId}`]);
      const { rows: counts } = await client.query(
        'SELECT count(*)::int AS count, COALESCE(max(position), -1) + 1 AS next FROM business_photos WHERE owner_id = $1',
        [ownerId],
      );
      if (counts[0].count >= photoMaxCount)
        throw fail(
          409,
          `The business already has ${photoMaxCount} photos. Remove one before adding another.`,
        );
      const { rows } = await client.query(
        `INSERT INTO business_photos
           (owner_id, id, caption, album, mime_type, bytes, added_by, source_url, position, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING ${photoColumns}`,
        [
          ownerId,
          id,
          caption,
          album,
          mimeType,
          bytes.byteLength,
          input.by,
          input.sourceUrl ?? null,
          counts[0].next,
          Buffer.from(bytes),
        ],
      );
      return photoInfo(rows[0]);
    });
  }

  async function photo(id: string) {
    const { rows } = await pool.query(
      'SELECT data, mime_type FROM business_photos WHERE owner_id = $1 AND id = $2',
      [ownerId, id],
    );
    if (!rows[0]) return undefined;
    return { bytes: rows[0].data as Uint8Array, mimeType: rows[0].mime_type as string };
  }

  async function updatePhoto(id: string, edit: z.input<typeof photoEditSchema>) {
    const parsed = photoEditSchema.parse(edit);
    const { rows } = await pool.query(
      `UPDATE business_photos
         SET caption = COALESCE($3, caption), album = COALESCE($4, album)
       WHERE owner_id = $1 AND id = $2
       RETURNING ${photoColumns}`,
      [ownerId, id, parsed.caption ?? null, parsed.album ?? null],
    );
    if (!rows[0]) throw fail(404, 'That photo no longer exists.');
    return photoInfo(rows[0]);
  }

  async function reorderPhotos(ids: string[]) {
    const order = photoOrderSchema.parse({ ids }).ids;
    return transaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`business:${ownerId}`]);
      const { rows } = await client.query<{ id: string }>(
        'SELECT id FROM business_photos WHERE owner_id = $1',
        [ownerId],
      );
      const current = new Set(rows.map((row) => row.id));
      if (
        new Set(order).size !== order.length ||
        order.length !== current.size ||
        order.some((id) => !current.has(id))
      )
        throw fail(409, 'The gallery changed since you opened it. Reload it and try again.');
      await client.query(
        `UPDATE business_photos AS photo SET position = ordered.position
         FROM unnest($2::uuid[]) WITH ORDINALITY AS ordered(id, position)
         WHERE photo.owner_id = $1 AND photo.id = ordered.id`,
        [ownerId, order],
      );
      const { rows: photos } = await client.query(
        `SELECT ${photoColumns} FROM business_photos WHERE owner_id = $1 ORDER BY position, created_at`,
        [ownerId],
      );
      return photos.map(photoInfo);
    }, pool);
  }

  async function removePhoto(id: string) {
    await pool.query('DELETE FROM business_photos WHERE owner_id = $1 AND id = $2', [ownerId, id]);
  }

  function registerRoutes(app: FastifyInstance) {
    const idParams = z.object({ id: z.uuid() });
    app.get('/api/business-profile', async (_request, response) => {
      response.header('cache-control', 'no-store');
      return read();
    });
    app.put('/api/business-profile', async (request, response) => {
      const body = z
        .object({ changes: businessChangesSchema, revision: z.uuid().nullable() })
        .strict()
        .parse(request.body);
      response.header('cache-control', 'no-store');
      return save(body.changes, 'owner', { expectedRevision: body.revision });
    });
    app.post('/api/business-profile/photos', async (request, response) => {
      const file = await request.file();
      if (!file) throw fail(400, 'Choose a photo to upload.');
      const text = (name: string) => {
        const field = file.fields[name];
        return field && !Array.isArray(field) && 'value' in field && typeof field.value === 'string'
          ? field.value
          : undefined;
      };
      const caption = text('caption') ?? '';
      const album = photoAlbumSchema.optional().parse(text('album') || undefined);
      const bytes = await file.toBuffer();
      response.header('cache-control', 'no-store');
      return addPhoto(bytes, { caption, by: 'owner', ...(album ? { album } : {}) });
    });
    app.put('/api/business-profile/photos/order', async (request, response) => {
      const body = photoOrderSchema.parse(request.body);
      response.header('cache-control', 'no-store');
      return { photos: await reorderPhotos(body.ids) };
    });
    app.patch<{ Params: { id: string } }>(
      '/api/business-profile/photos/:id',
      async (request, response) => {
        const { id } = idParams.parse(request.params);
        response.header('cache-control', 'no-store');
        return updatePhoto(id, photoEditSchema.parse(request.body));
      },
    );
    app.get<{ Params: { id: string } }>(
      '/api/business-profile/photos/:id',
      async (request, response) => {
        const { id } = idParams.parse(request.params);
        const found = await photo(id);
        if (!found) throw fail(404, 'That photo no longer exists.');
        return response
          .header('content-type', found.mimeType)
          .header('cache-control', 'private, no-store')
          .header('x-content-type-options', 'nosniff')
          .send(Buffer.from(found.bytes));
      },
    );
    app.delete<{ Params: { id: string } }>(
      '/api/business-profile/photos/:id',
      async (request, response) => {
        const { id } = idParams.parse(request.params);
        await removePhoto(id);
        response.header('cache-control', 'no-store');
        return { ok: true };
      },
    );
  }

  return {
    initialize,
    read,
    save,
    addPhoto,
    photo,
    updatePhoto,
    reorderPhotos,
    removePhoto,
    registerRoutes,
  };
}

export type BusinessProfileService = ReturnType<typeof createBusinessProfile>;
