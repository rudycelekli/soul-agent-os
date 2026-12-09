import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import Fastify from 'fastify';
import pg from 'pg';
import { businessFieldPaths, type BusinessProfile } from '../src/shared/business-profile.ts';
import { defaultLayout, widgetIds } from '../src/shared/business-dashboard.ts';
import { createBusinessDashboard } from '../src/server/business-dashboard.ts';
import { createBusinessDashboardAgent } from '../src/server/business-dashboard-agent.ts';
import { transaction } from '../src/server/transaction.ts';
import { registerLocalAccess } from '../src/server/access.ts';
import { trustBasis } from '../src/server/trust-basis.ts';
import { checkJevTrust } from '../src/server/trust-jev.ts';
import { jevPolicy } from '../src/server/trust-jev-policy.ts';

type Failure = Error & { statusCode?: number; notRun?: boolean };

function profileWith(filled: number): BusinessProfile {
  const profile: Record<string, Record<string, string | null>> = {};
  businessFieldPaths.forEach((path, index) => {
    const [section, key] = path.split('.') as [string, string];
    profile[section] ??= {};
    profile[section][key] = index < filled ? 'x' : null;
  });
  return profile as unknown as BusinessProfile;
}

type Stubs = {
  filled: number;
  pending: number;
  calls: Record<string, number>;
  failTasks: boolean;
};

const databaseTest = (
  name: string,
  run: (context: {
    open: (ownerId: string) => Promise<ReturnType<typeof createBusinessDashboard>>;
    pool: pg.Pool;
    stubs: Stubs;
  }) => Promise<void>,
) =>
  test(name, { skip: !process.env.TEST_DATABASE_URL, timeout: 30_000 }, async (t) => {
    const schema = `test_business_dashboard_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    const pool = new pg.Pool({ connectionString: url.href });
    t.after(async () => {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    const stubs: Stubs = { filled: 0, pending: 0, calls: {}, failTasks: false };
    const count = (key: string) => {
      stubs.calls[key] = (stubs.calls[key] ?? 0) + 1;
    };
    const open = async (ownerId: string) => {
      const dashboard = createBusinessDashboard({
        pool,
        ownerId,
        profile: {
          read: async () => {
            count('profile');
            return { profile: profileWith(stubs.filled), photos: [] };
          },
        },
        sources: {
          openTasks: async () => {
            count('openTasks');
            if (stubs.failTasks) throw new Error('tasks unavailable');
            return { open: 2, waiting: 1, doneLast7Days: 4 };
          },
          schedules: async () => {
            count('schedules');
            return { active: 1, next: null };
          },
          approvals: async () => {
            count('approvals');
            return { pending: stubs.pending };
          },
          spend: async () => {
            count('spend');
            return { monthUsd: 3, limitUsd: null };
          },
          activity: async () => {
            count('activity');
            return [];
          },
          scheduleTitles: async () => {
            count('scheduleTitles');
            return [{ id: 'schedule-1', title: 'Reply to new reviews', enabled: true }];
          },
        },
      });
      await dashboard.initialize();
      return dashboard;
    };
    await run({ open, pool, stubs });
  });

const status = (code: number) => (error: Failure) =>
  error.statusCode === code && error.notRun === true;

databaseTest('without a saved row the default layout is returned', async ({ open }) => {
  const dashboard = await open('owner-a');
  const snapshot = await dashboard.read();
  assert.equal(snapshot.revision, null);
  assert.deepEqual(snapshot.layout, defaultLayout);
});

databaseTest(
  'independent cards start while profile and approvals are pending',
  async ({ pool }) => {
    const order: string[] = [];
    const delayed = async (name: string) => {
      await new Promise<void>((resolve) => setImmediate(resolve));
      order.push(name);
    };
    const dashboard = createBusinessDashboard({
      pool,
      ownerId: 'parallel-reads',
      profile: {
        read: async () => {
          await delayed('profile finished');
          return { profile: profileWith(0), photos: [] };
        },
      },
      sources: {
        approvals: async () => {
          await delayed('approvals finished');
          return { pending: 0 };
        },
        openTasks: async () => {
          order.push('tasks started');
          return { open: 2, waiting: 1, doneLast7Days: 0 };
        },
        schedules: async () => ({ active: 0, next: null }),
        spend: async () => ({ monthUsd: 0, limitUsd: null }),
        activity: async () => [],
        scheduleTitles: async () => [],
      },
    });
    await dashboard.initialize();

    const snapshot = await dashboard.read();

    assert.equal(order[0], 'tasks started', order.join(', '));
    assert.deepEqual(snapshot.widgets.open_tasks, {
      ok: true,
      data: { open: 2, waiting: 1, doneLast7Days: 0 },
    });
  },
);

databaseTest('saving stores the layout and a new revision', async ({ open }) => {
  const dashboard = await open('owner-a');
  const saved = await dashboard.save([{ id: 'month_spend', size: 'wide' }], 'owner', {
    expectedRevision: null,
  });
  const snapshot = await dashboard.read();
  assert.equal(snapshot.revision, saved.revision);
  assert.deepEqual(snapshot.layout, [{ id: 'month_spend', size: 'wide' }]);
});

databaseTest('a stale revision is refused and keeps the first layout', async ({ open }) => {
  const dashboard = await open('owner-a');
  const first = await dashboard.save([{ id: 'month_spend', size: 'wide' }], 'owner', {
    expectedRevision: null,
  });
  await assert.rejects(
    dashboard.save([{ id: 'open_tasks', size: 'small' }], 'agent', { expectedRevision: null }),
    (error: Failure) =>
      status(409)(error) &&
      error.message === 'Someone changed this dashboard. Reload to see the latest version.',
  );
  await assert.rejects(
    dashboard.save([{ id: 'open_tasks', size: 'small' }], 'agent', {
      expectedRevision: randomUUID(),
    }),
    status(409),
  );
  const snapshot = await dashboard.read();
  assert.equal(snapshot.revision, first.revision);
  assert.deepEqual(snapshot.layout, [{ id: 'month_spend', size: 'wide' }]);
});

databaseTest('owners never see each other’s dashboard', async ({ open }) => {
  const a = await open('owner-a');
  const b = await open('owner-b');
  await a.save([{ id: 'month_spend', size: 'wide' }], 'owner', { expectedRevision: null });
  const seen = await b.read();
  assert.equal(seen.revision, null);
  assert.deepEqual(seen.layout, defaultLayout);
});

databaseTest('a failing source only fails its own card', async ({ open, stubs }) => {
  stubs.failTasks = true;
  const dashboard = await open('owner-a');
  const { widgets } = await dashboard.read();
  assert.deepEqual(widgets.open_tasks, { ok: false, error: 'tasks unavailable' });
  for (const id of [
    'pending_approvals',
    'profile_completeness',
    'upcoming_schedules',
    'month_spend',
    'recent_activity',
    'automations',
  ] as const)
    assert.equal(widgets[id]?.ok, true, id);
});

databaseTest(
  'the automations card marks templates that already have a schedule',
  async ({ open }) => {
    const dashboard = await open('owner-a');
    const { widgets } = await dashboard.read();
    const card = widgets.automations;
    assert.equal(card?.ok, true);
    const items = (
      card as { ok: true; data: { items: { id: string; scheduleId: string | null }[] } }
    ).data.items;
    assert.equal(items.find((item) => item.id === 'review_replies')?.scheduleId, 'schedule-1');
    assert.equal(items.find((item) => item.id === 'weekly_report')?.scheduleId, null);
  },
);

databaseTest('sources of cards outside the layout are not called', async ({ open, stubs }) => {
  const dashboard = await open('owner-a');
  await dashboard.save([{ id: 'open_tasks', size: 'small' }], 'owner', { expectedRevision: null });
  const { widgets } = await dashboard.read();
  assert.equal(stubs.calls.spend ?? 0, 0);
  assert.equal('month_spend' in widgets, false);
  assert.equal(widgets.open_tasks?.ok, true);
});

databaseTest(
  'attention lists approvals first, then an incomplete profile',
  async ({ open, stubs }) => {
    stubs.pending = 3;
    const dashboard = await open('owner-a');
    assert.deepEqual((await dashboard.read()).attention, [
      { kind: 'approvals', count: 3 },
      { kind: 'profile', count: 0 },
    ]);
    assert.equal(stubs.calls.profile, 1);
    assert.equal(stubs.calls.approvals, 1);
  },
);

databaseTest(
  'attention is empty when nothing is pending and half the profile is filled',
  async ({ open, stubs }) => {
    stubs.filled = 12;
    const dashboard = await open('owner-a');
    assert.deepEqual((await dashboard.read()).attention, []);
  },
);

databaseTest('a stored id that left the catalog is dropped on read', async ({ open, pool }) => {
  const dashboard = await open('owner-a');
  await pool.query(
    `INSERT INTO business_dashboard (owner_id, revision, layout, updated_by)
     VALUES ('owner-a', $1, $2, 'owner')`,
    [
      randomUUID(),
      JSON.stringify({
        widgets: [
          { id: 'revenue', size: 'small' },
          { id: 'month_spend', size: 'wide' },
        ],
      }),
    ],
  );
  const snapshot = await dashboard.read();
  assert.deepEqual(snapshot.layout, [{ id: 'month_spend', size: 'wide' }]);
  assert.equal('revenue' in snapshot.widgets, false);
});

databaseTest('saving an id outside the catalog is refused', async ({ open }) => {
  const dashboard = await open('owner-a');
  await assert.rejects(
    dashboard.save([{ id: 'revenue', size: 'small' }] as never, 'owner', {
      expectedRevision: null,
    }),
    (error: Failure) => status(400)(error) && error.message.startsWith('widgets.0.id: '),
  );
});

databaseTest('the dashboard routes need the owner key', async ({ open }) => {
  const app = Fastify({ logger: false });
  registerLocalAccess(app, 4310, { key: 'synthetic-local-access' });
  (await open('owner-a')).registerRoutes(app);
  const anonymous = { host: 'localhost:4310', origin: 'http://localhost:4310' };
  const owner = { ...anonymous, cookie: 'nod-access-4310=synthetic-local-access' };
  try {
    const read = await app.inject({
      method: 'GET',
      url: '/api/business-dashboard',
      headers: anonymous,
    });
    assert.equal(read.statusCode, 401);
    const write = await app.inject({
      method: 'PUT',
      url: '/api/business-dashboard',
      headers: anonymous,
      payload: { revision: null, widgets: [{ id: 'month_spend', size: 'wide' }] },
    });
    assert.equal(write.statusCode, 401);
    const allowed = await app.inject({
      method: 'GET',
      url: '/api/business-dashboard',
      headers: owner,
    });
    assert.equal(allowed.statusCode, 200, allowed.body);
    assert.deepEqual(allowed.json().layout, defaultLayout);
    assert.equal(allowed.json().revision, null);
  } finally {
    await app.close();
  }
});

function fakeDashboardAgent(
  dashboard: ReturnType<typeof createBusinessDashboard>,
  verdict: Record<string, unknown> = { confirm: false, basis: { kind: 'message', index: 0 } },
) {
  const checks: string[] = [];
  const asked: {
    action: string;
    input: Record<string, unknown>;
    options: Record<string, unknown>;
  }[] = [];
  const agent = createBusinessDashboardAgent({
    dashboard,
    trust: () =>
      ({
        check: async (_turn: unknown, action: string) => {
          checks.push(action);
          return verdict;
        },
      }) as never,
    approvals: () =>
      ({
        request: async (
          _turn: unknown,
          action: string,
          input: Record<string, unknown>,
          options: Record<string, unknown>,
        ) => {
          asked.push({ action, input, options });
          return 'asked';
        },
      }) as never,
  });
  return { agent, checks, asked };
}

const agentContext = {
  turn: { threadId: randomUUID(), turnId: randomUUID() },
  provenance: { sourceMessageId: null },
};

databaseTest('agent layout changes are refused before running', async ({ open }) => {
  const { agent } = fakeDashboardAgent(await open('owner-a'));
  const refused = (error: Failure) => status(400)(error);
  for (const args of [
    { revision: null, widgets: [{ id: 'revenue', size: 'small' }] },
    {
      revision: null,
      widgets: [
        { id: 'month_spend', size: 'small' },
        { id: 'month_spend', size: 'wide' },
      ],
    },
    {
      revision: null,
      widgets: [
        ...defaultLayout,
        { id: 'business_card', size: 'small' },
        { id: 'open_tasks', size: 'wide' },
      ],
    },
    { revision: 'yesterday', widgets: [{ id: 'month_spend', size: 'small' }] },
  ])
    assert.throws(() => agent.validate('NOD_business_dashboard_update', args), refused);
});

databaseTest('an approved agent layout is saved by the agent', async ({ open, pool }) => {
  const dashboard = await open('owner-a');
  const first = await dashboard.save([{ id: 'month_spend', size: 'wide' }], 'owner', {
    expectedRevision: null,
  });
  const { agent } = fakeDashboardAgent(dashboard);
  const args = {
    revision: first.revision,
    widgets: [
      { id: 'business_card', size: 'wide' },
      { id: 'open_tasks', size: 'small' },
    ],
  };
  agent.validate('NOD_business_dashboard_update', args);
  const saved = (await agent.execute('NOD_business_dashboard_update', args)) as {
    revision: string;
  };
  assert.notEqual(saved.revision, first.revision);
  const { rows } = await pool.query(
    'SELECT revision, updated_by FROM business_dashboard WHERE owner_id = $1',
    ['owner-a'],
  );
  assert.deepEqual(rows, [{ revision: saved.revision, updated_by: 'agent' }]);
  assert.deepEqual((await dashboard.read()).layout, args.widgets);
});

databaseTest('an agent layout rides the caller’s transaction', async ({ open, pool }) => {
  const dashboard = await open('owner-a');
  const { agent } = fakeDashboardAgent(dashboard);
  const stopped = new Error('turn stopped');
  await assert.rejects(
    transaction(async (client) => {
      await agent.execute(
        'NOD_business_dashboard_update',
        { revision: null, widgets: [{ id: 'open_tasks', size: 'wide' }] },
        client,
      );
      throw stopped;
    }, pool),
    stopped,
  );
  const { rows } = await pool.query('SELECT 1 FROM business_dashboard');
  assert.equal(rows.length, 0);
  assert.equal((await dashboard.layout()).revision, null);
});

databaseTest('an agent layout from a stale revision never runs', async ({ open }) => {
  const dashboard = await open('owner-a');
  const first = await dashboard.save([{ id: 'month_spend', size: 'wide' }], 'owner', {
    expectedRevision: null,
  });
  const { agent, checks, asked } = fakeDashboardAgent(dashboard);
  const stale = { revision: null, widgets: [{ id: 'open_tasks', size: 'small' }] };
  await assert.rejects(
    agent.request('business_dashboard_update', stale, agentContext),
    status(409),
  );
  assert.deepEqual(checks, []);
  assert.deepEqual(asked, []);
  await assert.rejects(agent.execute('NOD_business_dashboard_update', stale), status(409));
  const snapshot = await dashboard.read();
  assert.equal(snapshot.revision, first.revision);
  assert.deepEqual(snapshot.layout, [{ id: 'month_spend', size: 'wide' }]);
});

databaseTest('an agent layout the owner did not ask for waits for approval', async ({ open }) => {
  const dashboard = await open('owner-a');
  const { agent, checks, asked } = fakeDashboardAgent(dashboard, {
    confirm: true,
    reason: 'The owner did not ask to change the dashboard.',
  });
  const args = { revision: null, widgets: [{ id: 'business_card', size: 'wide' }] };
  assert.equal(await agent.request('business_dashboard_update', args, agentContext), 'asked');
  assert.deepEqual(checks, ['NOD_business_dashboard_update']);
  assert.equal(asked[0]?.action, 'NOD_business_dashboard_update');
  assert.deepEqual(asked[0]?.input, args);
  assert.equal(asked[0]?.options.allowed, false);
  assert.equal(asked[0]?.options.basis, undefined);
  const snapshot = await dashboard.read();
  assert.equal(snapshot.revision, null);
  assert.deepEqual(snapshot.layout, defaultLayout);
});

databaseTest('reading the dashboard as the agent writes nothing', async ({ open, pool }) => {
  const dashboard = await open('owner-a');
  const { agent, checks, asked } = fakeDashboardAgent(dashboard);
  const result = (await agent.request('business_dashboard_get', {}, agentContext)) as {
    revision: string | null;
    layout: unknown;
    catalog: { id: string }[];
  };
  assert.equal(result.revision, null);
  assert.deepEqual(result.layout, defaultLayout);
  assert.deepEqual(
    result.catalog.map(({ id }) => id),
    [...widgetIds],
  );
  assert.deepEqual(checks, []);
  assert.deepEqual(asked, []);
  const { rows } = await pool.query('SELECT count(*)::int AS count FROM business_dashboard');
  assert.equal(rows[0].count, 0);
});

const businessSettings = [
  'NOD_business_profile_update',
  'NOD_business_profile_add_photo',
  'NOD_business_dashboard_update',
];

test('business changes need the owner words, like any Soul setting', () => {
  for (const name of businessSettings) {
    const action = { name, arguments: {} };
    assert.equal(
      trustBasis(
        { run: true, source: 'standing', terms: [] },
        { action, standingInstruction: 'Keep my business dashboard tidy.' },
      ),
      undefined,
      name,
    );
    assert.equal(
      trustBasis({ run: true, because: 'schedule approval', terms: [] }, {
        action,
        scheduledApproval: { id: 'approval-1' },
      } as never),
      undefined,
      name,
    );
    assert.equal(trustBasis({ run: true, source: 'read' }, { action }), undefined, name);
    assert.equal(
      trustBasis(
        { run: true, source: 'message:0', terms: [] },
        {
          action,
          userMessages: [
            { id: 'owner-message', at: '2033-06-20T18:30:00Z', text: 'Show my business card.' },
          ],
        },
      )?.kind,
      'message',
      name,
    );
  }
});

test('the trust classifier asks the Soul settings question for business changes', async () => {
  const model = {
    provider: 'openrouter',
    requested: 'typesafe/jev-1.14',
    served: 'typesafe/jev-1.14-20261014',
  };
  const raw = {
    choice: 'message:0',
    probability: 1,
    model,
    additional: {
      ...Object.fromEntries(
        Object.keys(jevPolicy.features).map((feature) => [
          feature,
          { choice: false, probability: 0.99 },
        ]),
      ),
      effect: { choice: 'update', probability: 1 },
    },
  };
  for (const name of businessSettings) {
    const questions: string[] = [];
    await checkJevTrust(
      {
        check: async (request) => {
          questions.push(request.question.instructions ?? '');
          return {
            choice: true,
            probability: 0.99,
            model,
            additional: {
              owner_method: {
                choice: 'any',
                probability: 1,
                probabilities: { any: 1, app: 0, browser: 0, unclear: 0 },
              },
            },
          };
        },
      },
      {
        userMessages: [{ at: '2033-06-20T18:30:00Z', text: 'Show my business card.' }],
        action: { name, arguments: {} },
      },
      raw,
      { provider: model.provider, model: model.requested },
    );
    assert.equal(questions.length, 1, name);
    assert.ok(questions[0]!.endsWith(jevPolicy.ownerQuestions.owner_settings), name);
  }
});
