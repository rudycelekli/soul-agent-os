import { z } from 'zod';
import { noteChars } from './memory.ts';

export const businessSections = ['identity', 'legal', 'location', 'contact', 'operations'] as const;
export type Section = (typeof businessSections)[number];

const short = (key: string) => ({ key, long: false });
const long = (key: string) => ({ key, long: true });

export const businessFields: Record<Section, readonly { key: string; long: boolean }[]> = {
  identity: [short('name'), short('industry'), long('description')],
  legal: [
    short('legalName'),
    short('taxId'),
    short('legalRepresentative'),
    short('registeredAddress'),
  ],
  location: [
    short('address'),
    short('city'),
    short('region'),
    short('postalCode'),
    short('country'),
    short('mapsUrl'),
  ],
  contact: [
    short('phone'),
    short('email'),
    short('website'),
    short('whatsapp'),
    short('instagram'),
    short('facebook'),
  ],
  operations: [long('hours'), long('policies'), long('tone'), long('services')],
};

export type FieldPath = `${Section}.${string}`;

export const businessFieldPaths: FieldPath[] = businessSections.flatMap((section) =>
  businessFields[section].map((field): FieldPath => `${section}.${field.key}`),
);

export const legalPaths: FieldPath[] = businessFieldPaths.filter((path) =>
  path.startsWith('legal.'),
);

export const shortMax = 200;
export const longMax = 2000;

const fieldSchema = (isLong: boolean) =>
  z
    .string()
    .trim()
    .max(isLong ? longMax : shortMax)
    .nullable();

const sectionSchema = (section: Section) =>
  z.strictObject(
    Object.fromEntries(
      businessFields[section].map((field) => [field.key, fieldSchema(field.long)]),
    ),
  );

export const businessProfileSchema = z.strictObject(
  Object.fromEntries(businessSections.map((section) => [section, sectionSchema(section)])),
);

export type BusinessProfile = z.infer<typeof businessProfileSchema>;

export type FieldSource = { by: 'owner' | 'agent'; at: string; url?: string };

// Renamed fields, as 'section.oldKey': 'section.newKey'. Adding or removing a field needs no entry.
export const businessFieldRenames: Readonly<Record<string, FieldPath>> = {};

const storedValue = (stored: unknown, path: string): unknown => {
  const [section, key] = path.split('.') as [string, string];
  if (!stored || typeof stored !== 'object') return undefined;
  const fields = (stored as Record<string, unknown>)[section];
  return fields && typeof fields === 'object'
    ? (fields as Record<string, unknown>)[key]
    : undefined;
};

// Brings a saved profile to today's fields: new ones start empty, removed ones drop, renamed ones keep their value.
export function normalizeBusinessProfile(
  stored: unknown,
  renames: Readonly<Record<string, FieldPath>> = businessFieldRenames,
): BusinessProfile {
  const profile: Record<string, Record<string, string | null>> = {};
  for (const section of businessSections) profile[section] = {};
  const set = (path: string, value: unknown) => {
    const [section, key] = path.split('.') as [string, string];
    profile[section]![key] = typeof value === 'string' && value.trim() ? value : null;
  };
  for (const path of businessFieldPaths) set(path, storedValue(stored, path));
  for (const [from, to] of Object.entries(renames))
    if (valueIsEmpty(profile, to)) set(to, storedValue(stored, from));
  return profile as BusinessProfile;
}

const valueIsEmpty = (profile: Record<string, Record<string, string | null>>, path: string) => {
  const [section, key] = path.split('.') as [string, string];
  return !profile[section]?.[key];
};

// The sources of a saved profile, keeping only fields that still exist (renamed ones included).
export function normalizeBusinessSources(
  stored: unknown,
  renames: Readonly<Record<string, FieldPath>> = businessFieldRenames,
): Partial<Record<FieldPath, FieldSource>> {
  const saved = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
  const known = new Set<string>(businessFieldPaths);
  const sources: Partial<Record<FieldPath, FieldSource>> = {};
  for (const [path, source] of Object.entries(saved))
    if (known.has(path) && source && typeof source === 'object')
      sources[path as FieldPath] = source as FieldSource;
  for (const [from, to] of Object.entries(renames)) {
    const source = saved[from];
    if (!sources[to] && source && typeof source === 'object') sources[to] = source as FieldSource;
  }
  return sources;
}

const longPaths = new Set<string>(
  businessSections.flatMap((section) =>
    businessFields[section].filter((field) => field.long).map((field) => `${section}.${field.key}`),
  ),
);

export const businessChangesSchema = z
  .partialRecord(
    z.enum(businessFieldPaths as [FieldPath, ...FieldPath[]]),
    z.string().trim().max(longMax).nullable(),
  )
  .superRefine((changes, ctx) => {
    const entries = Object.entries(changes);
    if (entries.length < 1 || entries.length > businessFieldPaths.length) {
      ctx.addIssue({
        code: 'custom',
        message: `Business changes need between 1 and ${businessFieldPaths.length} fields`,
      });
    }
    for (const [path, value] of entries) {
      if (typeof value === 'string' && !longPaths.has(path) && value.length > shortMax) {
        ctx.addIssue({
          code: 'custom',
          path: [path],
          message: `Business field ${path} is limited to ${shortMax} characters`,
        });
      }
    }
  });

export const photoTypes = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/webp': 'RIFF....WEBP',
} as const;

export const photoMaxBytes = 10 * 1024 * 1024;
export const photoMaxCount = 30;
export const photoCaptionMax = 200;

export const photoAlbums = ['premises', 'products', 'team', 'events', 'other'] as const;
export type PhotoAlbum = (typeof photoAlbums)[number];
export const photoAlbumSchema = z.enum(photoAlbums);

export const photoAlbumLabels: Record<PhotoAlbum, string> = {
  premises: 'Premises',
  products: 'Products',
  team: 'Team',
  events: 'Events',
  other: 'Other',
};

export const photoCopyMax = 10;

const startsWith = (bytes: Uint8Array, prefix: readonly number[]) =>
  bytes.length >= prefix.length && prefix.every((byte, index) => bytes[index] === byte);

export function sniffImage(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (startsWith(bytes, photoTypes['image/jpeg'])) return 'image/jpeg';
  if (startsWith(bytes, photoTypes['image/png'])) return 'image/png';
  const pattern = photoTypes['image/webp'];
  if (
    bytes.length >= pattern.length &&
    [...pattern].every((char, index) => char === '.' || bytes[index] === char.charCodeAt(0))
  )
    return 'image/webp';
  return null;
}

const noteFieldChars = 400;

type NoteProfile = Partial<Record<Section, Partial<Record<string, string | null | undefined>>>>;

export function businessProfileNote(
  profile: NoteProfile,
  keep: (value: string) => boolean = () => true,
): string {
  const get = (path: string) => {
    const [section, key] = path.split('.') as [Section, string];
    const value = (profile[section]?.[key] ?? '').replace(/[\s\p{Cc}]+/gu, ' ').trim();
    const short =
      value.length > noteFieldChars ? `${value.slice(0, noteFieldChars).trimEnd()}…` : value;
    return short && keep(short) ? short : '';
  };
  const place = [
    get('location.address'),
    get('location.city'),
    get('location.region'),
    get('location.country'),
  ]
    .filter(Boolean)
    .join(', ');
  const name = get('identity.name');
  const industry = get('identity.industry');
  const sentences: string[] = [];
  if (name || industry || place) {
    const head = [name, industry].filter(Boolean).join(', ');
    sentences.push(`Business: ${head}${place ? ` in ${place}` : ''}.`);
  }
  const labelled: [string, string][] = [
    ['About', get('identity.description')],
    ['Legal name', get('legal.legalName')],
    ['Registered address', get('legal.registeredAddress')],
    ['Phone', get('contact.phone')],
    ['Email', get('contact.email')],
    ['Website', get('contact.website')],
    ['WhatsApp', get('contact.whatsapp')],
    ['Instagram', get('contact.instagram')],
    ['Facebook', get('contact.facebook')],
    ['Hours', get('operations.hours')],
    ['Policies', get('operations.policies')],
    ['Tone', get('operations.tone')],
    ['Services', get('operations.services')],
  ];
  for (const [label, value] of labelled) {
    if (value) sentences.push(`${label}: ${value.replace(/[.\s]+$/, '')}.`);
  }
  return sentences.join(' ').slice(0, noteChars).trim();
}
