import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultLayout,
  layoutSchema,
  profileCompleteness,
  widgetIds,
} from '../src/shared/business-dashboard.ts';

test('defaultLayout has seven distinct catalog widgets and a wide recent_activity', () => {
  assert.equal(defaultLayout.length, 7);
  const ids = defaultLayout.map((widget) => widget.id);
  assert.equal(new Set(ids).size, 7);
  for (const id of ids) assert.ok((widgetIds as readonly string[]).includes(id));
  assert.equal(defaultLayout.find((widget) => widget.id === 'recent_activity')?.size, 'wide');
  assert.equal(defaultLayout.find((widget) => widget.id === 'automations')?.size, 'wide');
});

test('layoutSchema accepts the default and an empty layout', () => {
  assert.equal(layoutSchema.safeParse({ widgets: defaultLayout }).success, true);
  assert.equal(layoutSchema.safeParse({ widgets: [] }).success, true);
});

test('layoutSchema rejects repeated ids, unknown ids, unknown sizes and more widgets than the catalog', () => {
  const small = (id: string) => ({ id, size: 'small' });
  assert.equal(
    layoutSchema.safeParse({ widgets: [small('open_tasks'), small('open_tasks')] }).success,
    false,
  );
  assert.equal(layoutSchema.safeParse({ widgets: [small('revenue')] }).success, false);
  assert.equal(
    layoutSchema.safeParse({ widgets: [{ id: 'open_tasks', size: 'huge' }] }).success,
    false,
  );
  const eight = [...widgetIds.map(small), small('extra')];
  assert.equal(layoutSchema.safeParse({ widgets: eight }).success, false);
});

test('profileCompleteness counts only non-blank fields over all 23 paths', () => {
  assert.deepEqual(profileCompleteness({}), { filled: 0, total: 23 });
  assert.deepEqual(
    profileCompleteness({ identity: { name: 'Café Sol' }, contact: { phone: '   ', email: null } }),
    { filled: 1, total: 23 },
  );
});
