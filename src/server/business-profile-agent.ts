import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import {
  businessChangesSchema,
  businessFieldPaths,
  legalPaths,
  photoAlbumSchema,
  photoCaptionMax,
  photoCopyMax,
  photoMaxBytes,
  photoMaxCount,
  sniffImage,
  type BusinessProfile,
  type FieldPath,
} from '../shared/business-profile.ts';
import {
  personKinds,
  personSchema,
  teamSettingsSchema,
  type Person,
} from '../shared/business-people.ts';
import { untrustedBlock } from '../shared/untrusted.ts';
import type { createApprovals } from './approvals.ts';
import type { BusinessPeopleService } from './business-people.ts';
import type { BusinessProfileService } from './business-profile.ts';
import type { TurnRef } from './thread.ts';
import type { createTrust } from './trust.ts';

type Trust = Pick<ReturnType<typeof createTrust>, 'check'>;
type Approvals = Pick<Awaited<ReturnType<typeof createApprovals>>, 'request'>;
type RequestOptions = NonNullable<Parameters<Approvals['request']>[3]>;

const fail = (statusCode: number, message: string) =>
  Object.assign(new Error(message), { statusCode, notRun: true as const });

const pathSchema = z.enum(businessFieldPaths as [FieldPath, ...FieldPath[]]);

const updateSchema = z.strictObject({
  revision: z.uuid().nullable(),
  changes: businessChangesSchema,
  urls: z.partialRecord(pathSchema, z.url({ protocol: /^https?$/ }).max(2048)).optional(),
});

const photoInput = z.strictObject({
  workspaceFile: z.string().trim().min(1).max(1024),
  caption: z.string().trim().max(photoCaptionMax).optional(),
  album: photoAlbumSchema.optional(),
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .optional(),
});

const photoArgs = photoInput.extend({ sha256: z.string().regex(/^[0-9a-f]{64}$/) });

const peopleInput = z.strictObject({ kind: z.enum(personKinds).optional() });

const personSaveInput = z
  .strictObject({
    id: z.uuid().optional(),
    revision: z.uuid().optional(),
    person: personSchema,
  })
  .refine((input) => (input.id === undefined) === (input.revision === undefined), {
    message: 'Pass both id and revision to change a person, or neither to add one.',
  });

const personRemoveInput = z.strictObject({ id: z.uuid(), revision: z.uuid() });
const teamSettingsInput = teamSettingsSchema;

const personFields = [
  'kind',
  'name',
  'jobTitle',
  'role',
  'approves',
  'phone',
  'whatsapp',
  'telegram',
  'email',
  'chatAccess',
  'tags',
  'notes',
] as const;

function personChanges(current: Person | undefined, next: z.output<typeof personSchema>) {
  return personFields.flatMap((field) => {
    const before = current?.[field];
    const after = next[field];
    if (JSON.stringify(before) === JSON.stringify(after)) return [];
    return [{ field, ...(current ? { current: before } : {}), next: after }];
  });
}

const copyInput = z.strictObject({ ids: z.array(z.uuid()).min(1).max(photoCopyMax) });

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const actionName = (action: string) => action.replace(/^NOD_/, '');

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function parseUpdate(args: Record<string, unknown>) {
  const input = updateSchema.parse(args);
  const changed = Object.keys(input.changes) as FieldPath[];
  for (const path of Object.keys(input.urls ?? {}))
    if (!changed.includes(path as FieldPath))
      throw fail(400, `The source url for ${path} names a field that is not being changed.`);
  for (const path of changed)
    if (legalPaths.includes(path) && !input.urls?.[path]?.startsWith('https://'))
      throw fail(400, 'Legal details need the page they came from.');
  return input;
}

const valueAt = (profile: BusinessProfile, path: FieldPath) => {
  const [section, key] = path.split('.') as [string, string];
  return profile[section]?.[key] ?? null;
};

export function createBusinessAgent(options: {
  profile: BusinessProfileService;
  people: BusinessPeopleService;
  trust: () => Trust;
  approvals: () => Approvals;
  readWorkspaceFile: (turn: TurnRef, path: string, maxBytes: number) => Promise<Uint8Array>;
  writeWorkspaceFile: (turn: TurnRef, path: string, bytes: Uint8Array) => Promise<void>;
}) {
  const { profile, people, readWorkspaceFile } = options;

  async function currentPerson(id: string, revision: string) {
    const current = await people.get(id);
    if (!current) throw fail(404, 'That person is no longer in the business. Read the team again.');
    if (current.revision !== revision)
      throw fail(
        409,
        'That person changed since you read it. Read the team again with business_profile_people_get before proposing changes.',
      );
    return current;
  }

  async function readPhoto(turn: TurnRef, path: string) {
    const bytes = await readWorkspaceFile(turn, path, photoMaxBytes);
    if (!sniffImage(bytes))
      throw fail(
        415,
        `${path} isn’t a JPEG, PNG or WebP image. Download the photo itself, not the page that shows it.`,
      );
    return bytes;
  }

  function validate(action: string, args: Record<string, unknown>) {
    const name = actionName(action);
    if (name === 'business_profile_update') parseUpdate(args);
    else if (name === 'business_profile_add_photo') photoArgs.parse(args);
    else if (name === 'business_profile_person_save') personSaveInput.parse(args);
    else if (name === 'business_profile_person_remove') personRemoveInput.parse(args);
    else if (name === 'business_profile_team_settings_save') teamSettingsInput.parse(args);
    else throw new Error(`${action} is not a business profile change.`);
  }

  async function request(
    action: string,
    args: Record<string, unknown>,
    context: {
      turn: TurnRef;
      provenance: Omit<RequestOptions, 'signal' | 'admit' | 'allowed' | 'basis' | 'details'>;
      signal?: AbortSignal;
      admit?: RequestOptions['admit'];
    },
  ) {
    const { turn, provenance, signal, admit } = context;
    if (action === 'business_profile_get') {
      const current = await profile.read();
      return untrustedBlock('business profile', JSON.stringify(current));
    }
    if (action === 'business_profile_people_get') {
      const { kind } = peopleInput.parse(args);
      return untrustedBlock(
        'business people',
        JSON.stringify({ people: await people.list(kind), settings: await people.settings() }),
      );
    }
    if (action === 'business_profile_copy_photos') {
      const { ids } = copyInput.parse(args);
      const { photos } = await profile.read();
      const copied = [];
      for (const id of [...new Set(ids)]) {
        const info = photos.find((photo) => photo.id === id);
        const found = info && (await profile.photo(id));
        if (!info || !found)
          throw fail(404, `Photo ${id} is not in the gallery. Read the profile again.`);
        const workspaceFile = `gallery-${id}.${extensions[found.mimeType] ?? 'img'}`;
        await options.writeWorkspaceFile(turn, workspaceFile, found.bytes);
        copied.push({ id, workspaceFile, caption: info.caption, album: info.album });
      }
      return untrustedBlock('business photos', JSON.stringify({ copied }));
    }
    let input: Record<string, unknown>;
    let shown: Record<string, unknown>;
    if (action === 'business_profile_update') {
      const update = parseUpdate(args);
      const current = await profile.read();
      if (current.revision !== update.revision)
        throw fail(
          409,
          'The business profile changed since you read it. Read it again with business_profile_get before proposing changes.',
        );
      const changed = Object.keys(update.changes) as FieldPath[];
      const ownerFields = changed.filter((path) => current.sources[path]?.by === 'owner');
      input = update;
      shown = {
        changes: changed.map((path) => ({
          field: path,
          current: valueAt(current.profile, path),
          next: update.changes[path] ?? null,
          ...(update.urls?.[path] ? { source: update.urls[path] } : {}),
          ...(ownerFields.includes(path) ? { writtenByOwner: true } : {}),
        })),
      };
    } else if (action === 'business_profile_add_photo') {
      const photo = photoInput.parse(args);
      if ((await profile.read()).photos.length >= photoMaxCount)
        throw fail(
          409,
          `The business already has ${photoMaxCount} photos. Ask the owner to remove one before adding another.`,
        );
      const bytes = await readPhoto(turn, photo.workspaceFile);
      input = { ...photo, sha256: digest(bytes) };
      shown = {
        workspaceFile: photo.workspaceFile,
        caption: photo.caption ?? '',
        ...(photo.album ? { album: photo.album } : {}),
        ...(photo.sourceUrl ? { source: photo.sourceUrl } : {}),
        bytes: bytes.byteLength,
      };
    } else if (action === 'business_profile_person_save') {
      const save = personSaveInput.parse(args);
      const current = save.id ? await currentPerson(save.id, save.revision!) : undefined;
      const changes = personChanges(current, save.person);
      if (current && !changes.length) throw fail(400, 'Those details are already saved.');
      input = save;
      shown = {
        person: current?.name ?? save.person.name,
        ...(current ? {} : { new: true }),
        changes,
      };
    } else if (action === 'business_profile_person_remove') {
      const remove = personRemoveInput.parse(args);
      const current = await currentPerson(remove.id, remove.revision);
      input = remove;
      shown = { person: current.name, role: current.role, kind: current.kind };
    } else if (action === 'business_profile_team_settings_save') {
      const next = teamSettingsInput.parse(args);
      const current = await people.settings();
      if (current.restrictToAllowlist === next.restrictToAllowlist)
        throw fail(400, 'That setting is already saved.');
      input = next;
      shown = {
        restrictToAllowlist: next.restrictToAllowlist,
        effect: next.restrictToAllowlist
          ? 'Numbers outside the team get a generic reply with no business data.'
          : 'Numbers outside the team get no reply.',
      };
    } else throw new Error(`${action} is not a business profile action.`);
    const nodAction = `NOD_${action}`;
    const verdict = await options.trust().check(turn, nodAction, input, signal);
    return options.approvals().request(turn, nodAction, input, {
      ...provenance,
      signal,
      allowed: false,
      admit,
      details: { ...shown, ...(verdict.confirm ? { reason: verdict.reason } : {}) },
    });
  }

  async function execute(
    action: string,
    args: Record<string, unknown>,
    provenance: { threadId: string; turnId: string },
    client?: PoolClient,
  ): Promise<unknown> {
    const name = actionName(action);
    if (name === 'business_profile_update') {
      const update = parseUpdate(args);
      return profile.save(
        update.changes,
        'agent',
        {
          expectedRevision: update.revision,
          ...(update.urls ? { urls: update.urls } : {}),
        },
        client,
      );
    }
    if (name === 'business_profile_add_photo') {
      const photo = photoArgs.parse(args);
      const turn = { threadId: provenance.threadId, turnId: provenance.turnId };
      const bytes = await readPhoto(turn, photo.workspaceFile);
      if (digest(bytes) !== photo.sha256)
        throw Object.assign(
          new Error(
            `${photo.workspaceFile} changed after it was approved. Ask to add the photo again.`,
          ),
          { notRun: true },
        );
      return profile.addPhoto(
        bytes,
        {
          by: 'agent',
          ...(photo.caption ? { caption: photo.caption } : {}),
          ...(photo.album ? { album: photo.album } : {}),
          ...(photo.sourceUrl ? { sourceUrl: photo.sourceUrl } : {}),
        },
        client,
      );
    }
    if (name === 'business_profile_person_save') {
      const save = personSaveInput.parse(args);
      return save.id
        ? people.update(save.id, save.person, save.revision!, client)
        : people.create(save.person, 'agent', client);
    }
    if (name === 'business_profile_person_remove') {
      const remove = personRemoveInput.parse(args);
      return people.remove(remove.id, remove.revision, client);
    }
    if (name === 'business_profile_team_settings_save')
      return people.saveSettings(teamSettingsInput.parse(args), client);
    throw new Error(`${action} is not a business profile change.`);
  }

  return { request, validate, execute };
}

export type BusinessAgent = ReturnType<typeof createBusinessAgent>;
