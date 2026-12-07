import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import Fastify from 'fastify';
import type { Pool } from 'pg';
import { registerLocalAccess } from '../src/server/access.ts';
import { checkAction, createBusinessMcp } from '../src/server/business-mcp.ts';
import { serveBusinessMcp } from '../src/providers/business-mcp.ts';
import type { Person } from '../src/shared/business-people.ts';
import { normalizeBusinessProfile } from '../src/shared/business-profile.ts';

const person = (overrides: Partial<Person>): Person => ({
  id: randomUUID(),
  kind: 'member',
  name: 'Ana',
  jobTitle: '',
  role: 'collaborator',
  approves: [],
  phone: '+56 9 1111 1111',
  whatsapp: '+56 9 2222 2222',
  telegram: 'ana_private',
  email: 'ana@example.com',
  chatAccess: false,
  tags: [],
  notes: 'private note',
  addedBy: 'owner',
  revision: randomUUID(),
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

const owner = person({ name: 'Dueña', role: 'owner' });
const marketing = person({ name: 'Marta', role: 'approver', approves: ['posts'] });
const helper = person({ name: 'Pablo', role: 'collaborator' });
const supplier = person({ name: 'Proveedor', kind: 'contact', role: 'none', tags: ['supplier'] });
const people = [owner, marketing, helper, supplier];

test('a team member may only have the categories they approve done under the business rules', () => {
  assert.equal(
    checkAction(people, marketing.id, 'publish_instagram_post').decision,
    'allowed_by_rules',
  );
  const payment = checkAction(people, marketing.id, 'stripe_create_payment');
  assert.equal(payment.decision, 'needs_owner_approval');
  assert.deepEqual(payment.approvedBy, ['Dueña']);
  assert.equal(
    checkAction(people, helper.id, 'publish_instagram_post').decision,
    'needs_owner_approval',
  );
  assert.equal(
    checkAction(people, supplier.id, 'publish_instagram_post').decision,
    'needs_owner_approval',
  );
  assert.equal(checkAction(people, randomUUID(), 'read_calendar').person, null);
});

async function server() {
  const audit: unknown[][] = [];
  const pool = {
    query: async (_sql: string, values?: unknown[]) => {
      if (values) audit.push(values);
      return { rows: [] };
    },
  } as unknown as Pool;
  const mcp = createBusinessMcp({
    pool,
    ownerId: 'owner-a',
    profile: {
      read: async () => ({
        profile: normalizeBusinessProfile({ identity: { name: 'Hotel Sur' } }),
        sources: {},
        revision: null,
        photos: [],
      }),
    },
    people: {
      list: async (kind?: Person['kind']) =>
        kind ? people.filter((entry) => entry.kind === kind) : people,
      settings: async () => ({ restrictToAllowlist: false }),
    },
    serve: serveBusinessMcp,
  });
  const app = Fastify();
  registerLocalAccess(app, 4100, { key: 'k'.repeat(43), bearer: true });
  mcp.registerRoutes(app);
  await app.ready();
  const call = (body: Record<string, unknown>, key = 'k'.repeat(43)) =>
    app.inject({
      method: 'POST',
      url: '/api/business-mcp',
      headers: {
        host: 'localhost:4100',
        authorization: `Bearer ${key}`,
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        'user-agent': 'test-harness',
      },
      payload: body,
    });
  return { app, call, audit };
}

test('the business MCP needs the owner key and never returns phone numbers, emails or notes', async (t) => {
  const { app, call, audit } = await server();
  t.after(() => app.close());

  const refused = await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, 'x'.repeat(43));
  assert.equal(refused.statusCode, 401);

  const init = await call({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    },
  });
  assert.equal(init.statusCode, 200);
  assert.equal(init.json().result.serverInfo.name, 'soul-business');

  for (const kind of ['member', 'contact']) {
    const listed = await call({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'business_list_people', arguments: { kind } },
    });
    const text = listed.json().result.content[0].text as string;
    assert.ok(text.includes(kind === 'member' ? 'Marta' : 'Proveedor'));
    for (const secret of ['1111', '2222', 'ana_private', 'ana@example.com', 'private note'])
      assert.ok(!text.includes(secret), `${secret} leaked`);
  }

  const resource = await call({
    jsonrpc: '2.0',
    id: 3,
    method: 'resources/read',
    params: { uri: 'soul://business/profile' },
  });
  assert.ok((resource.json().result.contents[0].text as string).includes('Hotel Sur'));

  assert.deepEqual(
    audit.map((values) => values.slice(1)),
    [
      ['tool', 'business_list_people', 'test-harness', true],
      ['tool', 'business_list_people', 'test-harness', true],
      ['resource', 'profile', 'test-harness', true],
    ],
  );
  assert.ok(audit.every((values) => values[0] === 'owner-a'));
});
