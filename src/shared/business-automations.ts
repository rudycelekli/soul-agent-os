import type { FieldPath } from './business-profile.ts';

export const automationIds = ['overdue_invoices', 'review_replies', 'weekly_report'] as const;
export type AutomationId = (typeof automationIds)[number];

export const businessKinds = ['hospitality', 'retail', 'services', 'health'] as const;
export type BusinessKind = (typeof businessKinds)[number];

export type AutomationTemplate = {
  title: string;
  when: string;
  description: string;
  cron: string;
  needs: FieldPath[];
  recommendedFor: readonly BusinessKind[];
  prompt: string;
};

export const needLabels: Partial<Record<FieldPath, string>> = {
  'contact.email': 'email',
  'operations.policies': 'policies',
  'operations.tone': 'tone',
  'location.mapsUrl': 'map listing link',
  'identity.name': 'business name',
};

export const kindLabels: Record<BusinessKind, string> = {
  hospitality: 'restaurants and hospitality',
  retail: 'shops and salons',
  services: 'service businesses',
  health: 'clinics and health',
};

const approval =
  'Never send, publish or pay anything on your own: show me every draft and wait for my approval.';
const quiet = 'If there is nothing new, end the run without messaging me.';
const profile =
  'First read my business profile with business_profile_get and use its name, tone, policies and contact details.';

export const automationTemplates: Record<AutomationId, AutomationTemplate> = {
  overdue_invoices: {
    title: 'Chase overdue invoices',
    when: 'Mondays and Thursdays, 9:00',
    description: 'Finds unpaid invoices past their due date and drafts a polite reminder for each.',
    cron: '0 9 * * 1,4',
    needs: ['contact.email', 'operations.policies', 'operations.tone'],
    recommendedFor: ['services', 'health'],
    prompt: `${profile} Look in my connected email and accounting apps for invoices that are past their due date and still unpaid. For each one, draft a short, polite payment reminder in my business's tone with the invoice number, amount, due date and how to pay according to my policies. Group the drafts in one list, oldest first, and mark the ones you already reminded before. ${approval} If no connected app has my invoices, tell me once which app to connect. ${quiet}`,
  },
  review_replies: {
    title: 'Reply to new reviews',
    when: 'Every day, 10:00',
    description:
      'Checks your map listing and social pages for new reviews and drafts a reply to each.',
    cron: '0 10 * * *',
    needs: ['location.mapsUrl', 'operations.tone'],
    recommendedFor: ['hospitality', 'retail', 'health'],
    prompt: `${profile} Open my public map listing (location.mapsUrl) and my social pages and find reviews posted since the last run. Draft a reply to each one in my business's tone: thank happy customers by name, and for unhappy ones apologise, address the specific problem and offer a way to contact us, without admitting legal fault or offering refunds my policies do not cover. List negative reviews first. ${approval} If my profile has no map listing, ask me for it once. ${quiet}`,
  },
  weekly_report: {
    title: 'Send me the weekly business report',
    when: 'Mondays, 8:00',
    description: 'Sums up last week: what Soul did, sales, invoices, reviews and three priorities.',
    cron: '0 8 * * 1',
    needs: ['identity.name'],
    recommendedFor: businessKinds,
    prompt: `${profile} Write my weekly business report for the last seven days. Cover what you did for me (usage_get), open and finished tasks, sales and payments from my connected apps, overdue invoices and new reviews. Compare with the week before when the data allows. Keep it to one screen: five short lines of results, then the three things I should focus on this week. Say which figures you could not get and why, instead of guessing.`,
  },
};

const kindWords: Record<BusinessKind, string[]> = {
  hospitality: [
    'restaurant',
    'restaurante',
    'cafe',
    'cafeteria',
    'bar',
    'hotel',
    'hostal',
    'hostel',
    'bakery',
    'panaderia',
    'padaria',
    'catering',
    'food',
    'comida',
    'tourism',
    'turismo',
  ],
  retail: [
    'shop',
    'store',
    'retail',
    'tienda',
    'comercio',
    'loja',
    'boutique',
    'ecommerce',
    'e-commerce',
    'salon',
    'peluqueria',
    'barberia',
    'gym',
    'gimnasio',
  ],
  health: [
    'clinic',
    'clinica',
    'dental',
    'dentist',
    'dentista',
    'medical',
    'medico',
    'health',
    'salud',
    'saude',
    'veterinary',
    'veterinaria',
    'physio',
    'fisioterapia',
    'spa',
  ],
  services: [
    'agency',
    'agencia',
    'consulting',
    'consultoria',
    'consultora',
    'law',
    'legal',
    'abogado',
    'abogados',
    'advogado',
    'accounting',
    'contabilidad',
    'contable',
    'contabilidade',
    'software',
    'marketing',
    'construction',
    'construccion',
    'construtora',
    'freelance',
    'services',
    'servicios',
    'servicos',
    'b2b',
    'design',
    'diseno',
  ],
};

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();

export function businessKind(industry: string | null | undefined): BusinessKind | null {
  const words = new Set(plain(industry ?? '').split(/[^\p{L}\p{N}-]+/u));
  for (const kind of businessKinds)
    if (kindWords[kind].some((word) => words.has(word))) return kind;
  return null;
}

type ProfileLike = Partial<Record<string, Partial<Record<string, string | null | undefined>>>>;

export function missingFields(profile: ProfileLike, needs: readonly FieldPath[]): FieldPath[] {
  return needs.filter((path) => {
    const [section, field] = path.split('.') as [string, string];
    return (profile[section]?.[field] ?? '').trim() === '';
  });
}

const comparable = (text: string) =>
  plain(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export type AutomationState = {
  id: AutomationId;
  recommended: boolean;
  missing: FieldPath[];
  scheduleId: string | null;
  enabled: boolean;
};

export type AutomationsCard = { kind: BusinessKind | null; items: AutomationState[] };

export function automationsCard(
  profile: ProfileLike,
  schedules: { id: string; title: string; enabled: boolean }[],
): AutomationsCard {
  const kind = businessKind(profile.identity?.industry);
  const items = automationIds.map((id): AutomationState => {
    const template = automationTemplates[id];
    const match = schedules.find(
      (schedule) => comparable(schedule.title) === comparable(template.title),
    );
    return {
      id,
      recommended: kind !== null && template.recommendedFor.includes(kind),
      missing: missingFields(profile, template.needs),
      scheduleId: match?.id ?? null,
      enabled: match?.enabled ?? false,
    };
  });
  const rank = (item: AutomationState) => (item.scheduleId ? 2 : item.recommended ? 0 : 1);
  return { kind, items: items.toSorted((a, b) => rank(a) - rank(b)) };
}

export function automationSchedule(id: AutomationId, timeZone: string) {
  const template = automationTemplates[id];
  return {
    title: template.title,
    prompt: template.prompt,
    kind: 'recurring' as const,
    cron: template.cron,
    timeZone,
  };
}
