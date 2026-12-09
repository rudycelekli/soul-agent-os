import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  defaultLayout,
  layoutSchema,
  layoutWidgetSchema,
  profileCompleteness,
  type Activity,
  type AttentionItem,
  type DashboardSnapshot,
  type LayoutWidget,
  type OpenTasks,
  type Spend,
  type Upcoming,
  type WidgetData,
  type WidgetId,
  type WidgetResult,
} from '../shared/business-dashboard.ts';
import { automationsCard } from '../shared/business-automations.ts';
import type { BusinessProfile } from '../shared/business-profile.ts';
import { transaction } from './transaction.ts';

export type DashboardSources = {
  openTasks(): Promise<OpenTasks>;
  schedules(): Promise<Upcoming>;
  approvals(): Promise<{ pending: number }>;
  spend(): Promise<Spend>;
  activity(limit: number): Promise<Activity[]>;
  scheduleTitles(): Promise<{ id: string; title: string; enabled: boolean }[]>;
};

type Failure = Error & { statusCode: number; notRun: true };

const fail = (statusCode: number, message: string): Failure =>
  Object.assign(new Error(message), { statusCode, notRun: true as const });

const activityLimit = 8;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function attempt<T>(load: () => Promise<T>): Promise<WidgetResult<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    return { ok: false, error: message(error) };
  }
}

function storedLayout(value: unknown): LayoutWidget[] {
  const widgets = (value as { widgets?: unknown } | null)?.widgets;
  if (!Array.isArray(widgets)) return [];
  const seen = new Set<string>();
  const kept: LayoutWidget[] = [];
  for (const item of widgets) {
    const parsed = layoutWidgetSchema.safeParse(item);
    if (!parsed.success || seen.has(parsed.data.id)) continue;
    seen.add(parsed.data.id);
    kept.push(parsed.data);
  }
  return kept;
}

export function createBusinessDashboard(options: {
  pool: Pool;
  ownerId: string;
  profile: { read(): Promise<{ profile: BusinessProfile; photos: unknown[] }> };
  sources: DashboardSources;
}) {
  const { pool, ownerId, profile, sources } = options;

  async function initialize() {
    await pool.query(`CREATE TABLE IF NOT EXISTS business_dashboard (
      owner_id text PRIMARY KEY,
      revision uuid NOT NULL,
      layout jsonb NOT NULL,
      updated_by text NOT NULL CHECK (updated_by IN ('owner','agent')),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
  }

  async function layout(): Promise<{ revision: string | null; layout: LayoutWidget[] }> {
    const { rows } = await pool.query(
      'SELECT revision, layout FROM business_dashboard WHERE owner_id = $1',
      [ownerId],
    );
    const row = rows[0];
    return {
      revision: (row?.revision as string | undefined) ?? null,
      layout: row ? storedLayout(row.layout) : defaultLayout,
    };
  }

  async function read(): Promise<DashboardSnapshot> {
    const current = await layout();
    const present = new Set(current.layout.map((widget) => widget.id));
    const has = (id: WidgetId) => present.has(id);

    const profileRead = attempt(() => profile.read());
    const approvalsRead = attempt(() => sources.approvals());

    const widgets: Partial<Record<WidgetId, WidgetResult>> = {};
    const tasks: Promise<void>[] = [];
    const load = <
      K extends Exclude<
        WidgetId,
        'pending_approvals' | 'profile_completeness' | 'business_card' | 'automations'
      >,
    >(
      id: K,
      run: () => Promise<WidgetData[K]>,
    ) => {
      if (!has(id)) return;
      tasks.push(
        attempt(run).then((result) => {
          widgets[id] = result;
        }),
      );
    };
    load('open_tasks', () => sources.openTasks());
    load('upcoming_schedules', () => sources.schedules());
    load('month_spend', () => sources.spend());
    load('recent_activity', async () => ({ items: await sources.activity(activityLimit) }));
    if (has('automations'))
      tasks.push(
        attempt(async () => {
          const profileResult = await profileRead;
          if (!profileResult.ok) throw new Error(profileResult.error);
          return automationsCard(profileResult.data.profile, await sources.scheduleTitles());
        }).then((result) => {
          widgets.automations = result;
        }),
      );
    const [profileResult, approvalsResult] = await Promise.all([
      profileRead,
      approvalsRead,
      Promise.all(tasks),
    ]);

    if (has('pending_approvals')) widgets.pending_approvals = approvalsResult;
    if (has('profile_completeness'))
      widgets.profile_completeness = profileResult.ok
        ? {
            ok: true,
            data: {
              ...profileCompleteness(profileResult.data.profile),
              photos: profileResult.data.photos.length,
            },
          }
        : profileResult;
    if (has('business_card'))
      widgets.business_card = profileResult.ok
        ? {
            ok: true,
            data: {
              name: profileResult.data.profile.identity?.name ?? null,
              industry: profileResult.data.profile.identity?.industry ?? null,
              address: profileResult.data.profile.location?.address ?? null,
              hours: profileResult.data.profile.operations?.hours ?? null,
            },
          }
        : profileResult;

    const attention: AttentionItem[] = [];
    if (approvalsResult.ok && approvalsResult.data.pending > 0)
      attention.push({ kind: 'approvals', count: approvalsResult.data.pending });
    if (profileResult.ok) {
      const { filled, total } = profileCompleteness(profileResult.data.profile);
      if (filled < total / 2) attention.push({ kind: 'profile', count: 0 });
    }

    return { ...current, widgets, attention };
  }

  async function save(
    widgets: LayoutWidget[],
    by: 'owner' | 'agent',
    saveOptions: { expectedRevision: string | null },
    client?: PoolClient,
  ) {
    const parsed = layoutSchema.safeParse({ widgets });
    if (!parsed.success)
      throw fail(
        400,
        parsed.error.issues
          .map((issue) => `${issue.path.join('.') || 'widgets'}: ${issue.message}`)
          .join('; '),
      );
    const revision = randomUUID();
    const write = async (client: PoolClient) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `business-dashboard:${ownerId}`,
      ]);
      const { rows } = await client.query(
        'SELECT revision FROM business_dashboard WHERE owner_id = $1',
        [ownerId],
      );
      const current = (rows[0]?.revision as string | undefined) ?? null;
      if (current !== saveOptions.expectedRevision)
        throw fail(409, 'Someone changed this dashboard. Reload to see the latest version.');
      await client.query(
        `INSERT INTO business_dashboard (owner_id, revision, layout, updated_by, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (owner_id) DO UPDATE
           SET revision = $2, layout = $3, updated_by = $4, updated_at = now()`,
        [ownerId, revision, JSON.stringify(parsed.data), by],
      );
    };
    await (client ? write(client) : transaction(write, pool));
    return { revision };
  }

  function registerRoutes(app: FastifyInstance) {
    app.get('/api/business-dashboard', async (_request, response) => {
      response.header('cache-control', 'no-store');
      return read();
    });
    app.put('/api/business-dashboard', async (request, response) => {
      const body = z
        .object({ revision: z.uuid().nullable(), widgets: z.array(z.unknown()) })
        .strict()
        .parse(request.body);
      response.header('cache-control', 'no-store');
      return save(body.widgets as LayoutWidget[], 'owner', { expectedRevision: body.revision });
    });
  }

  return { initialize, layout, read, save, registerRoutes };
}

export type BusinessDashboardService = ReturnType<typeof createBusinessDashboard>;
