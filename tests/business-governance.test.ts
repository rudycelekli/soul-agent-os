import assert from 'node:assert/strict';
import test from 'node:test';
import {
  actionCategory,
  actionDecision,
  allowlist,
  cachedTeamMember,
  genericReply,
  inboundPolicy,
  registerTeamRoster,
  resolveSender,
  senderContext,
  teamInbound,
  teamMemberById,
} from '../src/shared/business-governance.ts';
import { personSchema, type Person, type PersonInput } from '../src/shared/business-people.ts';

const person = (input: PersonInput): Person => ({
  ...personSchema.parse(input),
  id: crypto.randomUUID(),
  revision: crypto.randomUUID(),
  addedBy: 'owner',
  createdAt: '2026-12-04T00:00:00.000Z',
  updatedAt: '2026-12-04T00:00:00.000Z',
});

const carmen = person({
  name: 'Carmen Reyes',
  jobTitle: 'Jefa de housekeeping',
  role: 'collaborator',
  whatsapp: '+56 9 1234 5678',
  chatAccess: true,
});
const pedro = person({
  name: 'Pedro Soto',
  role: 'approver',
  approves: ['payments'],
  telegram: '@PedroSoto',
  chatAccess: true,
});
const socia = person({
  name: 'Ana Díaz',
  role: 'owner',
  whatsapp: '+56 9 9876 5432',
  chatAccess: true,
});
const noAccess = person({ name: 'Luis', role: 'collaborator', whatsapp: '+56911112222' });
const supplier = person({ name: 'Proveedor ABC', kind: 'contact', whatsapp: '+56933334444' });
const team = [carmen, pedro, socia, noAccess, supplier];

test('allowlist holds only members with chat access', () => {
  assert.deepEqual(
    allowlist(team).map((p) => p.name),
    ['Carmen Reyes', 'Pedro Soto', 'Ana Díaz'],
  );
});

test('resolves a WhatsApp number whatever its format', () => {
  for (const id of ['56912345678', '+56912345678', '0056912345678']) {
    const found = resolveSender(team, { channel: 'whatsapp', id });
    assert.equal(found.kind, 'member');
    assert.equal(found.kind === 'member' && found.name, 'Carmen Reyes');
  }
});

test('a WhatsApp member matches only their full number, never one that ends the same', () => {
  const saved = person({
    name: 'Rosa Pinto',
    role: 'approver',
    approves: ['payments'],
    telegram: '@rosapinto',
    chatAccess: true,
  });
  const withoutCountryCode = { ...saved, whatsapp: '12345678' };
  for (const id of ['12345678', '5612345678', '4412345678', '+15512345678'])
    assert.equal(resolveSender([withoutCountryCode], { channel: 'whatsapp', id }).kind, 'unknown');
  for (const id of ['4956912345678', '956912345678', '5691234567', '56912345678@lid'])
    assert.equal(resolveSender(team, { channel: 'whatsapp', id }).kind, 'unknown');
});

test('a WhatsApp number is saved only with its country code', () => {
  for (const whatsapp of ['912345678', '56912345678', '+56', '+0 912345678', 'call me'])
    assert.equal(personSchema.safeParse({ name: 'Rosa', whatsapp }).success, false, whatsapp);
  for (const whatsapp of ['', '+56 9 1234 5678', '0056 9 1234 5678', '+1 (202) 555-0102'])
    assert.equal(personSchema.safeParse({ name: 'Rosa', whatsapp }).success, true, whatsapp);
});

test('resolves a Telegram user by username, ignoring @ and case', () => {
  const found = resolveSender(team, { channel: 'telegram', id: '777', username: 'pedrosoto' });
  assert.equal(found.kind === 'member' && found.name, 'Pedro Soto');
});

test('people without chat access, contacts and strangers are unknown', () => {
  for (const id of ['+56911112222', '+56933334444', '+56900000000'])
    assert.equal(resolveSender(team, { channel: 'whatsapp', id }).kind, 'unknown');
  assert.equal(resolveSender(team, { channel: 'telegram', id: '123' }).kind, 'unknown');
  assert.equal(resolveSender(team, { channel: 'telegram', id: '56912345678' }).kind, 'unknown');
});

test('an empty allowlist changes nothing: only the owner reaches Soul', () => {
  const unknown = { kind: 'unknown' } as const;
  for (const restrictToAllowlist of [false, true])
    assert.equal(inboundPolicy([noAccess, supplier], unknown, { restrictToAllowlist }), 'ignore');
});

test('team members converse; unknown contacts are ignored by default', () => {
  const member = resolveSender(team, { channel: 'whatsapp', id: '+56912345678' });
  const unknown = resolveSender(team, { channel: 'whatsapp', id: '+56900000000' });
  const settings = { restrictToAllowlist: false };
  assert.equal(inboundPolicy(team, member, settings), 'converse');
  assert.equal(inboundPolicy(team, unknown, settings), 'ignore');
});

test('restrictToAllowlist sends unknown contacts only the generic reply', () => {
  const unknown = resolveSender(team, { channel: 'whatsapp', id: '+56900000000' });
  const member = resolveSender(team, { channel: 'whatsapp', id: '+56912345678' });
  const settings = { restrictToAllowlist: true };
  assert.equal(inboundPolicy(team, unknown, settings, 'converse'), 'generic');
  assert.equal(inboundPolicy(team, member, settings), 'converse');
  assert.doesNotMatch(genericReply, /Carmen|Pedro|\d{6,}/);
});

test('maps actions to approval categories', () => {
  assert.equal(actionCategory('STRIPE_CREATE_REFUND'), 'payments');
  assert.equal(actionCategory('GMAIL_SEND_EMAIL'), 'customer_messages');
  assert.equal(actionCategory('INSTAGRAM_PUBLISH_POST'), 'posts');
  assert.equal(actionCategory('GOOGLECALENDAR_CREATE_EVENT'), 'calendar');
  assert.equal(actionCategory('SUPPLIER_CREATE_PURCHASE_ORDER'), 'supplier_purchases');
  assert.equal(actionCategory('GOOGLEDRIVE_FIND_FILE'), undefined);
});

test('a collaborator’s business action goes to the owner with a short reason', () => {
  const member = resolveSender(team, { channel: 'whatsapp', id: '+56912345678' });
  const result = actionDecision(member, 'STRIPE_CREATE_REFUND');
  assert.equal(result.decision, 'owner_approval');
  assert.match(result.decision === 'owner_approval' ? result.reason : '', /Carmen Reyes.*payments/);
});

test('actions outside the known categories also go to the owner unless an owner asked', () => {
  const collaborator = resolveSender(team, { channel: 'whatsapp', id: '+56912345678' });
  const approver = resolveSender(team, { channel: 'telegram', id: '1', username: 'pedrosoto' });
  const owner = resolveSender(team, { channel: 'whatsapp', id: '+56998765432' });
  for (const member of [collaborator, approver]) {
    const result = actionDecision(member, 'GOOGLEDRIVE_DELETE_FILE');
    assert.equal(result.decision, 'owner_approval');
    assert.match(result.decision === 'owner_approval' ? result.reason : '', /this action/);
  }
  assert.deepEqual(actionDecision(owner, 'GOOGLEDRIVE_DELETE_FILE'), { decision: 'owner_rules' });
});

test('an approver acts within their categories only', () => {
  const member = resolveSender(team, { channel: 'telegram', id: '1', username: 'pedrosoto' });
  assert.deepEqual(actionDecision(member, 'STRIPE_CREATE_REFUND'), { decision: 'owner_rules' });
  assert.equal(actionDecision(member, 'GMAIL_SEND_EMAIL').decision, 'owner_approval');
});

test('another owner follows the owner’s rules; an unknown contact always needs approval', () => {
  const owner = resolveSender(team, { channel: 'whatsapp', id: '+56998765432' });
  assert.deepEqual(actionDecision(owner, 'GMAIL_SEND_EMAIL'), { decision: 'owner_rules' });
  assert.equal(
    actionDecision({ kind: 'unknown' }, 'GOOGLEDRIVE_FIND_FILE').decision,
    'owner_approval',
  );
});

test('the context names the member’s role and what they can approve', () => {
  const member = resolveSender(team, { channel: 'telegram', id: '1', username: 'pedrosoto' });
  assert.match(senderContext(member), /Pedro Soto \(Approver\).*can approve: Payments/);
  assert.match(senderContext({ kind: 'unknown' }), /not in the team.*Do not share business data/);
});

test('the roster resolves members from memory and learns Telegram ids saved by username', async (t) => {
  let settings = { restrictToAllowlist: false };
  let people = team;
  registerTeamRoster(async () => ({ people, settings }));
  t.after(() => registerTeamRoster(undefined));

  // Before anyone writes, a Telegram member saved by @username is unknown by numeric id.
  assert.equal(cachedTeamMember({ channel: 'telegram', id: '4242' }).kind, 'unknown');
  const first = await teamInbound({ channel: 'telegram', id: '4242', username: 'PedroSoto' });
  assert.equal(first.policy, 'converse');
  assert.equal(first.resolution.kind === 'member' && first.resolution.name, 'Pedro Soto');
  // Later deliveries know the id without the username.
  assert.equal(cachedTeamMember({ channel: 'telegram', id: '4242' }).kind, 'member');

  // Changing Pedro's username drops the learned id.
  people = team.map((p) => (p.id === pedro.id ? { ...p, telegram: '@otro' } : p));
  await teamInbound({ channel: 'whatsapp', id: '+56900000000' });
  assert.equal(cachedTeamMember({ channel: 'telegram', id: '4242' }).kind, 'unknown');

  const stranger = await teamInbound({ channel: 'whatsapp', id: '+56900000000' });
  assert.deepEqual(stranger, { resolution: { kind: 'unknown' }, policy: 'ignore' });
  settings = { restrictToAllowlist: true };
  assert.equal((await teamInbound({ channel: 'whatsapp', id: '+56900000000' })).policy, 'generic');
  assert.equal((await teamInbound({ channel: 'whatsapp', id: '56912345678' })).policy, 'converse');
});

test('a stored person id resolves only while that person keeps chat access', () => {
  assert.equal(teamMemberById(team, carmen.id).kind, 'member');
  assert.equal(teamMemberById(team, noAccess.id).kind, 'unknown');
  assert.equal(teamMemberById(team, crypto.randomUUID()).kind, 'unknown');
});
