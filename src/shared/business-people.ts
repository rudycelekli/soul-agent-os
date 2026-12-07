import { z } from 'zod';

export const personKinds = ['member', 'contact'] as const;
export type PersonKind = (typeof personKinds)[number];

export const personRoles = ['owner', 'approver', 'collaborator', 'none'] as const;
export type PersonRole = (typeof personRoles)[number];

export const approvalCategories = [
  'payments',
  'posts',
  'customer_messages',
  'supplier_purchases',
  'calendar',
] as const;
export type ApprovalCategory = (typeof approvalCategories)[number];

export const personRoleLabels: Record<PersonRole, string> = {
  owner: 'Owner',
  approver: 'Approver',
  collaborator: 'Collaborator',
  none: 'No access',
};

export const personRoleHints: Record<PersonRole, string> = {
  owner: 'Full control, approves everything',
  approver: 'Approves the categories you choose',
  collaborator: 'Asks Soul for work, can’t approve',
  none: 'Part of the team, doesn’t use Soul',
};

export const approvalCategoryLabels: Record<ApprovalCategory, string> = {
  payments: 'Payments',
  posts: 'Posts',
  customer_messages: 'Messages to customers',
  supplier_purchases: 'Supplier purchases',
  calendar: 'Calendar',
};

export const peopleMax = 500;

const text = (max: number) => z.string().trim().max(max).default('');

// Digits of a number written with + or 00 and its country code; undefined without the country code.
export function internationalNumber(value: string) {
  const written = value.trim();
  if (!/^(\+|00)[\d\s().-]+$/.test(written)) return undefined;
  const digits = written.replace(/\D/g, '').replace(/^00/, '');
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : undefined;
}

export const whatsappNumberHint = 'Write it with the country code, such as +56 9 1234 5678.';

export const personSchema = z
  .strictObject({
    kind: z.enum(personKinds).default('member'),
    name: z.string().trim().min(1).max(120),
    jobTitle: text(120),
    role: z.enum(personRoles).default('none'),
    approves: z.array(z.enum(approvalCategories)).max(approvalCategories.length).default([]),
    phone: text(40),
    whatsapp: z
      .string()
      .trim()
      .max(40)
      .refine((value) => !value || internationalNumber(value) !== undefined, {
        message: `The WhatsApp number needs its country code. ${whatsappNumberHint}`,
      })
      .default(''),
    telegram: text(64),
    email: z.union([z.literal(''), z.email().max(200)]).default(''),
    chatAccess: z.boolean().default(false),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    notes: text(2000),
  })
  .superRefine((person, ctx) => {
    if (new Set(person.approves).size !== person.approves.length)
      ctx.addIssue({ code: 'custom', path: ['approves'], message: 'Name each category once.' });
    if (person.approves.length && person.role !== 'owner' && person.role !== 'approver')
      ctx.addIssue({
        code: 'custom',
        path: ['approves'],
        message: 'Only owners and approvers approve categories.',
      });
    if (person.chatAccess && person.role === 'none')
      ctx.addIssue({
        code: 'custom',
        path: ['chatAccess'],
        message: 'A person without access to Soul can’t talk to it in groups.',
      });
    if (person.chatAccess && !person.whatsapp && !person.telegram)
      ctx.addIssue({
        code: 'custom',
        path: ['chatAccess'],
        message: 'Add a WhatsApp number or Telegram user before allowing chat access.',
      });
  });

export type PersonInput = z.input<typeof personSchema>;
export type PersonData = z.output<typeof personSchema>;

export type Person = PersonData & {
  id: string;
  revision: string;
  addedBy: 'owner' | 'agent';
  createdAt: string;
  updatedAt: string;
};

export const teamSettingsSchema = z.strictObject({
  restrictToAllowlist: z.boolean(),
});
export type TeamSettings = z.output<typeof teamSettingsSchema>;
export const defaultTeamSettings: TeamSettings = { restrictToAllowlist: false };
