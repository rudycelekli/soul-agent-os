import assert from 'node:assert/strict';
import test from 'node:test';
import {
  businessChangesSchema,
  businessFieldPaths,
  businessProfileNote,
  legalPaths,
  sniffImage,
} from '../src/shared/business-profile.ts';
import { unsafe } from '../src/server/memory-tree.ts';
import { appPagePath } from '../src/shared/app-links.ts';
import { sidebarItems } from '../src/web/lib/navigation.ts';

test('sniffImage recognises jpeg, png and webp by their bytes', () => {
  assert.equal(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0])), 'image/jpeg');
  assert.equal(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d])), 'image/png');
  const webp = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ');
  assert.equal(sniffImage(webp), 'image/webp');
});

test('sniffImage rejects html, empty files and gif', () => {
  assert.equal(sniffImage(new TextEncoder().encode('<html></html>')), null);
  assert.equal(sniffImage(new Uint8Array()), null);
  assert.equal(sniffImage(new TextEncoder().encode('GIF89a......')), null);
});

test('businessChangesSchema rejects unknown paths, oversized short fields and empty objects', () => {
  assert.equal(businessFieldPaths.length, 23);
  assert.equal(legalPaths.length, 4);
  assert.equal(businessChangesSchema.safeParse({ 'legal.passport': 'x' }).success, false);
  assert.equal(
    businessChangesSchema.safeParse({ 'identity.name': 'a'.repeat(201) }).success,
    false,
  );
  assert.equal(businessChangesSchema.safeParse({}).success, false);
  assert.equal(
    businessChangesSchema.safeParse({ 'identity.description': 'a'.repeat(2000) }).success,
    true,
  );
  assert.equal(businessChangesSchema.safeParse({ 'location.city': null }).success, true);
});

test('businessProfileNote leaves out tax id and representative and is empty for an empty profile', () => {
  const note = businessProfileNote({
    identity: { name: 'Hotel Andes', industry: 'a hotel' },
    legal: { taxId: '76.123.456-7', legalRepresentative: 'Ana Rojas', legalName: 'Andes SpA' },
    location: { city: 'Puerto Varas', country: 'Chile' },
  });
  assert.match(note, /Hotel Andes/);
  assert.match(note, /Puerto Varas/);
  assert.doesNotMatch(note, /76\.123\.456-7/);
  assert.doesNotMatch(note, /Ana Rojas/);
  assert.equal(businessProfileNote({}), '');
});

test('businessProfileNote drops Argentine numbers that look like cards and keeps the rest', () => {
  const phones = ['+54 9 11 1002 3757', '+54 9 11 1008 7109'];
  for (const phone of phones) assert.ok(unsafe(phone));
  const note = businessProfileNote(
    {
      identity: { name: 'Café Sur', industry: 'a café' },
      location: { city: 'Buenos Aires', country: 'Argentina' },
      contact: { phone: phones[0], whatsapp: phones[1], email: 'hola@cafesur.example' },
      operations: { hours: 'Mon to Fri 8 to 20' },
    },
    (value) => !unsafe(value),
  );
  assert.equal(unsafe(note), false);
  assert.doesNotMatch(note, /1002|1008|Phone|WhatsApp/);
  assert.match(note, /Café Sur/);
  assert.match(note, /Buenos Aires/);
  assert.match(note, /Email: hola@cafesur\.example\./);
  assert.match(note, /Hours: Mon to Fri 8 to 20\./);
});

test('every sidebar page opens in the desktop app with the owner key', () => {
  for (const item of sidebarItems) assert.equal(appPagePath(item.path), item.path, item.path);
});
