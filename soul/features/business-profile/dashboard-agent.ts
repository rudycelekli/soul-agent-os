import type { PoolClient } from 'pg';
import { z } from 'zod';
import { layoutSchema, widgetCatalog, widgetIds } from '../shared/business-dashboard.ts';
import type { createApprovals } from './approvals.ts';
import type { BusinessDashboardService } from './business-dashboard.ts';
import type { TurnRef } from './thread.ts';
import type { createTrust } from './trust.ts';

type Trust = Pick<ReturnType<typeof createTrust>, 'check'>;
type Approvals = Pick<Awaited<ReturnType<typeof createApprovals>>, 'request'>;
type RequestOptions = NonNullable<Parameters<Approvals['request']>[3]>;

const fail = (statusCode: number, message: string) =>
  Object.assign(new Error(message), { statusCode, notRun: true as const });

const updateSchema = z.strictObject({
  revision: z.uuid().nullable(),
  widgets: layoutSchema.shape.widgets,
});

function parseUpdate(args: Record<string, unknown>) {
  const parsed = updateSchema.safeParse(args);
  if (!parsed.success)
    throw fail(
      400,
      parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'arguments'}: ${issue.message}`)
        .join('; '),
    );
  return parsed.data;
}

const catalog = widgetIds.map((id) => ({ id, ...widgetCatalog[id] }));

export function createBusinessDashboardAgent(options: {
  dashboard: Pick<BusinessDashboardService, 'layout' | 'save'>;
  trust: () => Trust;
  approvals: () => Approvals;
}) {
  const { dashboard } = options;

  function validate(action: string, args: Record<string, unknown>) {
    if (action !== 'NOD_business_dashboard_update')
      throw new Error(`${action} is not a business dashboard change.`);
    return parseUpdate(args);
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
    if (action === 'business_dashboard_get') {
      const { revision, layout } = await dashboard.layout();
      return { revision, layout, catalog };
    }
    if (action !== 'business_dashboard_update')
      throw new Error(`${action} is not a business dashboard action.`);
    const input = parseUpdate(args);
    const current = await dashboard.layout();
    if (current.revision !== input.revision)
      throw fail(
        409,
        'The business dashboard changed since you read it. Read it again with business_dashboard_get before proposing a layout.',
      );
    const nodAction = 'NOD_business_dashboard_update';
    const verdict = await options.trust().check(turn, nodAction, input, signal);
    return options.approvals().request(turn, nodAction, input, {
      ...provenance,
      signal,
      allowed: !verdict.confirm,
      ...(verdict.confirm ? {} : { basis: verdict.basis }),
      admit,
      details: {
        current: current.layout,
        ...(verdict.confirm ? { reason: verdict.reason } : {}),
      },
    });
  }

  async function execute(action: string, args: Record<string, unknown>, client?: PoolClient) {
    const input = validate(action, args);
    return dashboard.save(input.widgets, 'agent', { expectedRevision: input.revision }, client);
  }

  return { request, validate, execute };
}

export type BusinessDashboardAgent = ReturnType<typeof createBusinessDashboardAgent>;
