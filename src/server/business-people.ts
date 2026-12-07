import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  peopleMax,
  personKinds,
  personSchema,
  defaultTeamSettings,
  teamSettingsSchema,
  type Person,
  type PersonInput,
  type TeamSettings,
} from '../shared/business-people.ts';
import { loadTeamRoster, registerTeamRoster } from '../shared/business-governance.ts';
import { logFailure } from './failure-log.ts';
import { transaction } from './transaction.ts';

type Failure = Error & { statusCode: number; notRun: true };

const fail = (statusCode: number, message: string): Failure =>
  Object.assign(new Error(message), { statusCode, notRun: true as const });

const columns =
  'id, kind, name, job_title, role, approves, phone, whatsapp, telegram, email, chat_access, tags, notes, added_by, revision, created_at, updated_at';

function personFrom(row: Record<string, unknown>): Person {
  return {
    id: row.id as string,
    kind: row.kind as Person['kind'],
    name: row.name as string,
    jobTitle: row.job_title as string,
    role: row.role as Person['role'],
    approves: row.approves as Person['approves'],
    phone: row.phone as string,
    whatsapp: row.whatsapp as string,
    telegram: row.telegram as string,
    email: row.email as string,
    chatAccess: row.chat_access as boolean,
    tags: row.tags as string[],
    notes: row.notes as string,
    addedBy: row.added_by as Person['addedBy'],
    revision: row.revision as string,
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

const stale = () =>
  fail(409, 'This person changed since you opened it. Reload and apply your edit again.');

export function createBusinessPeople(options: { pool: Pool; ownerId: string }) {
  const { pool, ownerId } = options;

  const refresh = () =>
    loadTeamRoster().catch((cause) => logFailure('business_team_roster_failed', cause));

  // Channels read the team from memory, so reload it after each change. A change inside a caller's transaction is visible only after commit, so that reload waits a moment.
  const within = async <T>(
    client: PoolClient | undefined,
    write: (client: PoolClient) => Promise<T>,
  ) => {
    const result = await (client ? write(client) : transaction(write, pool));
    if (client) setTimeout(() => void refresh(), 2000).unref();
    else await refresh();
    return result;
  };

  const lock = (client: PoolClient) =>
    client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`business-people:${ownerId}`]);

  async function initialize() {
    await pool.query(`CREATE TABLE IF NOT EXISTS business_people (
      owner_id text NOT NULL,
      id uuid NOT NULL,
      kind text NOT NULL CHECK (kind IN ('member','contact')),
      name text NOT NULL,
      job_title text NOT NULL DEFAULT '',
      role text NOT NULL,
      approves text[] NOT NULL DEFAULT '{}',
      phone text NOT NULL DEFAULT '',
      whatsapp text NOT NULL DEFAULT '',
      telegram text NOT NULL DEFAULT '',
      email text NOT NULL DEFAULT '',
      chat_access boolean NOT NULL DEFAULT false,
      tags text[] NOT NULL DEFAULT '{}',
      notes text NOT NULL DEFAULT '',
      added_by text NOT NULL CHECK (added_by IN ('owner','agent')),
      revision uuid NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_id, id)
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS business_team_settings (
      owner_id text PRIMARY KEY,
      restrict_to_allowlist boolean NOT NULL DEFAULT false,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    // Messages that team members sent from WhatsApp or Telegram, so the trust check knows who asked.
    await pool.query(`CREATE TABLE IF NOT EXISTS business_team_inbound (
      owner_id text NOT NULL,
      message_id uuid NOT NULL,
      person_id uuid NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_id, message_id)
    )`);
    registerTeamRoster(async () => ({ people: await list('member'), settings: await settings() }));
    await refresh();
  }

  async function settings(client?: Pool | PoolClient): Promise<TeamSettings> {
    const { rows } = await (client ?? pool).query<{ restrict_to_allowlist: boolean }>(
      'SELECT restrict_to_allowlist FROM business_team_settings WHERE owner_id = $1',
      [ownerId],
    );
    return rows[0] ? { restrictToAllowlist: rows[0].restrict_to_allowlist } : defaultTeamSettings;
  }

  async function saveSettings(input: TeamSettings, client?: PoolClient) {
    const next = teamSettingsSchema.parse(input);
    return within(client, async (client) => {
      await client.query(
        `INSERT INTO business_team_settings (owner_id, restrict_to_allowlist) VALUES ($1, $2)
         ON CONFLICT (owner_id) DO UPDATE SET restrict_to_allowlist = $2, updated_at = now()`,
        [ownerId, next.restrictToAllowlist],
      );
      return next;
    });
  }

  async function list(kind?: Person['kind']) {
    const { rows } = await pool.query(
      `SELECT ${columns} FROM business_people
       WHERE owner_id = $1 AND ($2::text IS NULL OR kind = $2)
       ORDER BY lower(name), created_at`,
      [ownerId, kind ?? null],
    );
    return rows.map(personFrom);
  }

  async function get(id: string) {
    const { rows } = await pool.query(
      `SELECT ${columns} FROM business_people WHERE owner_id = $1 AND id = $2`,
      [ownerId, id],
    );
    return rows[0] ? personFrom(rows[0]) : undefined;
  }

  const values = (person: ReturnType<typeof personSchema.parse>) => [
    person.kind,
    person.name,
    person.jobTitle,
    person.role,
    person.approves,
    person.phone,
    person.whatsapp,
    person.telegram,
    person.email,
    person.chatAccess,
    person.tags,
    person.notes,
  ];

  async function create(input: PersonInput, by: 'owner' | 'agent', client?: PoolClient) {
    const person = personSchema.parse(input);
    return within(client, async (client) => {
      await lock(client);
      const { rows: counts } = await client.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM business_people WHERE owner_id = $1',
        [ownerId],
      );
      if ((counts[0]?.count ?? 0) >= peopleMax)
        throw fail(409, `The business already has ${peopleMax} people. Remove one first.`);
      const { rows } = await client.query(
        `INSERT INTO business_people
           (owner_id, id, kind, name, job_title, role, approves, phone, whatsapp, telegram, email,
            chat_access, tags, notes, added_by, revision)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING ${columns}`,
        [ownerId, randomUUID(), ...values(person), by, randomUUID()],
      );
      return personFrom(rows[0]);
    });
  }

  async function update(id: string, input: PersonInput, revision: string, client?: PoolClient) {
    const person = personSchema.parse(input);
    return within(client, async (client) => {
      await lock(client);
      const { rows } = await client.query(
        `UPDATE business_people
           SET kind = $4, name = $5, job_title = $6, role = $7, approves = $8, phone = $9,
               whatsapp = $10, telegram = $11, email = $12, chat_access = $13, tags = $14,
               notes = $15, revision = $16, updated_at = now()
         WHERE owner_id = $1 AND id = $2 AND revision = $3
         RETURNING ${columns}`,
        [ownerId, id, revision, ...values(person), randomUUID()],
      );
      if (!rows[0]) throw (await get(id)) ? stale() : fail(404, 'That person no longer exists.');
      return personFrom(rows[0]);
    });
  }

  async function remove(id: string, revision: string, client?: PoolClient) {
    return within(client, async (client) => {
      await lock(client);
      const { rowCount } = await client.query(
        'DELETE FROM business_people WHERE owner_id = $1 AND id = $2 AND revision = $3',
        [ownerId, id, revision],
      );
      if (!rowCount && (await get(id))) throw stale();
      return { ok: true };
    });
  }

  function registerRoutes(app: FastifyInstance) {
    const idParams = z.object({ id: z.uuid() });
    const query = z.object({ kind: z.enum(personKinds).optional() });
    const revisionBody = z.strictObject({ revision: z.uuid() });
    app.get('/api/business-people', async (request, response) => {
      response.header('cache-control', 'no-store');
      return { people: await list(query.parse(request.query).kind) };
    });
    app.post('/api/business-people', async (request, response) => {
      const body = z
        .strictObject({ person: z.record(z.string(), z.unknown()) })
        .parse(request.body);
      response.header('cache-control', 'no-store');
      return create(body.person as PersonInput, 'owner');
    });
    app.put<{ Params: { id: string } }>('/api/business-people/:id', async (request, response) => {
      const { id } = idParams.parse(request.params);
      const body = revisionBody
        .extend({ person: z.record(z.string(), z.unknown()) })
        .parse(request.body);
      response.header('cache-control', 'no-store');
      return update(id, body.person as PersonInput, body.revision);
    });
    app.delete<{ Params: { id: string } }>(
      '/api/business-people/:id',
      async (request, response) => {
        const { id } = idParams.parse(request.params);
        const { revision } = z.object({ revision: z.uuid() }).parse(request.query);
        response.header('cache-control', 'no-store');
        return remove(id, revision);
      },
    );
  }

  return { initialize, list, get, create, update, remove, settings, saveSettings, registerRoutes };
}

export type BusinessPeopleService = ReturnType<typeof createBusinessPeople>;
