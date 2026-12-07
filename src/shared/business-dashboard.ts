import { z } from 'zod';
import type { AutomationsCard } from './business-automations.ts';
import { businessFieldPaths } from './business-profile.ts';

export const widgetIds = [
  'pending_approvals',
  'profile_completeness',
  'open_tasks',
  'upcoming_schedules',
  'month_spend',
  'recent_activity',
  'business_card',
  'automations',
] as const;
export type WidgetId = (typeof widgetIds)[number];

export const widgetCatalog: Record<WidgetId, { title: string; description: string }> = {
  pending_approvals: { title: 'Approvals', description: 'Actions waiting for your approval' },
  profile_completeness: {
    title: 'Profile',
    description: 'How much of your business profile is filled in',
  },
  open_tasks: { title: 'Tasks', description: 'Open tasks and the ones that need you' },
  upcoming_schedules: { title: 'Schedules', description: 'Active schedules and the next run' },
  month_spend: { title: 'Spending this month', description: 'What Soul has spent this month' },
  recent_activity: { title: 'Recent activity', description: 'The latest things Soul did' },
  business_card: {
    title: 'Your business',
    description: 'Your business name, industry, address and hours',
  },
  automations: {
    title: 'Automations',
    description: 'One-click automations picked for your type of business',
  },
};

export const widgetSizes = ['small', 'wide'] as const;
export type WidgetSize = (typeof widgetSizes)[number];

export type LayoutWidget = { id: WidgetId; size: WidgetSize };

export const defaultLayout: LayoutWidget[] = [
  { id: 'pending_approvals', size: 'small' },
  { id: 'profile_completeness', size: 'small' },
  { id: 'open_tasks', size: 'small' },
  { id: 'upcoming_schedules', size: 'small' },
  { id: 'month_spend', size: 'small' },
  { id: 'automations', size: 'wide' },
  { id: 'recent_activity', size: 'wide' },
];

export const layoutWidgetSchema = z.strictObject({
  id: z.enum(widgetIds),
  size: z.enum(widgetSizes),
});

export const layoutSchema = z.strictObject({
  widgets: z
    .array(layoutWidgetSchema)
    .max(widgetIds.length)
    .refine((widgets) => new Set(widgets.map((widget) => widget.id)).size === widgets.length, {
      message: 'Dashboard widgets cannot repeat',
    }),
});

export function profileCompleteness(
  profile: Partial<Record<string, Partial<Record<string, string | null | undefined>>>>,
): { filled: number; total: number } {
  const filled = businessFieldPaths.filter((path) => {
    const [section, field] = path.split('.') as [string, string];
    return (profile[section]?.[field] ?? '').trim() !== '';
  }).length;
  return { filled, total: businessFieldPaths.length };
}

export type WidgetResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

export type AttentionItem = { kind: 'approvals' | 'profile'; count: number };

export type OpenTasks = { open: number; waiting: number; doneLast7Days: number };
export type Upcoming = { active: number; next: { title: string; at: string } | null };
export type Spend = { monthUsd: number; limitUsd: number | null };
export type Activity = { at: string; title: string; source: string };

export type WidgetData = {
  pending_approvals: { pending: number };
  profile_completeness: { filled: number; total: number; photos: number };
  open_tasks: OpenTasks;
  upcoming_schedules: Upcoming;
  month_spend: Spend;
  recent_activity: { items: Activity[] };
  business_card: {
    name: string | null;
    industry: string | null;
    address: string | null;
    hours: string | null;
  };
  automations: AutomationsCard;
};

export type DashboardSnapshot = {
  revision: string | null;
  layout: LayoutWidget[];
  widgets: Partial<Record<WidgetId, WidgetResult>>;
  attention: AttentionItem[];
};
