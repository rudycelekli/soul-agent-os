import assert from 'node:assert/strict';
import test from 'node:test';
import {
  automationIds,
  automationSchedule,
  automationTemplates,
  automationsCard,
  businessKind,
  missingFields,
} from '../src/shared/business-automations.ts';

test('businessKind reads the industry in Spanish, English and Portuguese, ignoring accents', () => {
  assert.equal(businessKind('Restaurante y cafetería'), 'hospitality');
  assert.equal(businessKind('Peluquería'), 'retail');
  assert.equal(businessKind('Clínica dental'), 'health');
  assert.equal(businessKind('Marketing agency'), 'services');
  assert.equal(businessKind('Contabilidade'), 'services');
  assert.equal(businessKind(''), null);
  assert.equal(businessKind(null), null);
  assert.equal(businessKind('Something else'), null);
});

test('every template has a five-field cron, a prompt that asks before acting and known needs', () => {
  for (const id of automationIds) {
    const template = automationTemplates[id];
    assert.equal(template.cron.split(' ').length, 5, id);
    assert.match(template.prompt, /business_profile_get/, id);
    assert.ok(template.needs.length > 0, id);
  }
  for (const id of ['overdue_invoices', 'review_replies'] as const)
    assert.match(automationTemplates[id].prompt, /wait for my approval/);
});

test('missingFields lists blank needs only', () => {
  assert.deepEqual(
    missingFields({ operations: { tone: 'Warm', policies: '  ' } }, [
      'operations.tone',
      'operations.policies',
      'contact.email',
    ]),
    ['operations.policies', 'contact.email'],
  );
});

test('automationsCard recommends by business kind and puts recommended first', () => {
  const card = automationsCard({ identity: { industry: 'Restaurante' } }, []);
  assert.equal(card.kind, 'hospitality');
  assert.deepEqual(
    card.items.map((item) => [item.id, item.recommended]),
    [
      ['review_replies', true],
      ['weekly_report', true],
      ['overdue_invoices', false],
    ],
  );
});

test('automationsCard without an industry recommends nothing and keeps the catalog order', () => {
  const card = automationsCard({}, []);
  assert.equal(card.kind, null);
  assert.deepEqual(
    card.items.map((item) => item.id),
    [...automationIds],
  );
  assert.ok(card.items.every((item) => !item.recommended && item.scheduleId === null));
});

test('automationsCard links a schedule with the same title and moves it last', () => {
  const card = automationsCard({ identity: { industry: 'Consulting' } }, [
    { id: 's1', title: 'chase overdue invoices.', enabled: false },
  ]);
  const last = card.items.at(-1)!;
  assert.equal(last.id, 'overdue_invoices');
  assert.equal(last.scheduleId, 's1');
  assert.equal(last.enabled, false);
});

test('automationSchedule builds a recurring schedule in the given time zone', () => {
  assert.deepEqual(automationSchedule('weekly_report', 'America/Santiago'), {
    title: 'Send me the weekly business report',
    prompt: automationTemplates.weekly_report.prompt,
    kind: 'recurring',
    cron: '0 8 * * 1',
    timeZone: 'America/Santiago',
  });
});
