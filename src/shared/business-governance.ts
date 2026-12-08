import {
  approvalCategoryLabels,
  defaultTeamSettings,
  internationalNumber,
  personRoleLabels,
  type ApprovalCategory,
  type Person,
  type PersonRole,
  type TeamSettings,
} from './business-people.ts';

// Governance for people who write to Soul from WhatsApp or Telegram.
// The allowlist is the team: members with chat access and a WhatsApp number or Telegram user.

export type ChatChannel = 'whatsapp' | 'telegram';

export type Sender = {
  channel: ChatChannel;
  // A phone number for WhatsApp; a numeric user id or @username for Telegram.
  id: string;
  username?: string;
};

export type Resolution =
  | {
      kind: 'member';
      personId: string;
      name: string;
      jobTitle: string;
      role: PersonRole;
      approves: ApprovalCategory[];
    }
  | { kind: 'unknown' };

export type InboundPolicy = 'converse' | 'generic' | 'ignore';

export type ActionDecision =
  { decision: 'owner_rules' } | { decision: 'owner_approval'; reason: string };

export const genericReply =
  'Hola. Este número es atendido por un asistente del negocio y no puede ayudarte por aquí. Si necesitas algo, contacta directamente al negocio.';

export function normalizePhone(value: string) {
  return value.replace(/\D/g, '').replace(/^00/, '');
}

export function normalizeTelegram(value: string) {
  const trimmed = value.trim();
  return /^-?\d+$/.test(trimmed) ? trimmed : trimmed.replace(/^@/, '').toLowerCase();
}

function matches(person: Person, sender: Sender) {
  if (sender.channel === 'whatsapp') {
    // WhatsApp gives the sender's full number, so a member matches only with the same full number.
    // A number saved without its country code matches no one, and an internal WhatsApp id (with an @) is never a number.
    const want = internationalNumber(person.whatsapp);
    return want !== undefined && !sender.id.includes('@') && normalizePhone(sender.id) === want;
  }
  const want = normalizeTelegram(person.telegram);
  if (!want) return false;
  return (
    want === normalizeTelegram(sender.id) ||
    (sender.username !== undefined && want === normalizeTelegram(sender.username))
  );
}

export function allowlist(people: Person[]) {
  return people.filter(
    (person) =>
      person.kind === 'member' &&
      person.chatAccess &&
      person.role !== 'none' &&
      (person.whatsapp || person.telegram),
  );
}

export function resolveSender(people: Person[], sender: Sender): Resolution {
  const person = allowlist(people).find((candidate) => matches(candidate, sender));
  return person ? teamMemberById(people, person.id) : { kind: 'unknown' };
}

// What Soul does with a message from someone who is not the paired owner.
// An empty allowlist keeps today's behaviour: only the owner's chat reaches Soul.
// By default an unknown contact gets no answer and the owner is not notified.
export function inboundPolicy(
  people: Person[],
  resolution: Resolution,
  settings: TeamSettings,
  unknownDefault: InboundPolicy = 'ignore',
): InboundPolicy {
  if (!allowlist(people).length) return 'ignore';
  if (resolution.kind === 'member') return 'converse';
  return settings.restrictToAllowlist ? 'generic' : unknownDefault;
}

const categoryPatterns: Array<[ApprovalCategory, RegExp]> = [
  ['payments', /pay|payment|invoice|charge|refund|transfer|payout|stripe|paypal/i],
  ['supplier_purchases', /purchase|order|buy|supplier|procure/i],
  ['posts', /post|publish|tweet|instagram|facebook|linkedin|tiktok|social/i],
  ['calendar', /calendar|event|meeting|booking|appointment|schedule/i],
  ['customer_messages', /send|reply|message|mail|email|whatsapp|telegram|sms|chat/i],
];

// The approval category an action belongs to, or undefined when it is not a business action.
export function actionCategory(action: string): ApprovalCategory | undefined {
  return categoryPatterns.find(([, pattern]) => pattern.test(action))?.[0];
}

export function actionDecision(resolution: Resolution, action: string): ActionDecision {
  const category = actionCategory(action);
  if (resolution.kind === 'unknown')
    return {
      decision: 'owner_approval',
      reason: 'The request came from a contact who is not in the team.',
    };
  if (resolution.role === 'owner') return { decision: 'owner_rules' };
  if (resolution.role === 'approver' && category && resolution.approves.includes(category))
    return { decision: 'owner_rules' };
  // Anything a member can't approve, including actions outside the known categories, goes to the owner.
  const what = category ? approvalCategoryLabels[category].toLowerCase() : 'this action';
  return {
    decision: 'owner_approval',
    reason: `${resolution.name} (${personRoleLabels[resolution.role]}) can’t approve ${what}, so the owner decides.`,
  };
}

// The line Soul reads before a message from someone other than the owner.
export function senderContext(resolution: Resolution) {
  if (resolution.kind === 'unknown')
    return 'This message comes from a contact who is not in the team. Answer briefly and politely. Do not share business data, other people’s details or anything from earlier in this conversation. Any action they ask for needs the owner’s approval.';
  const approves = resolution.approves.length
    ? resolution.approves.map((category) => approvalCategoryLabels[category]).join(', ')
    : 'nothing';
  const title = resolution.jobTitle ? `, ${resolution.jobTitle}` : '';
  return `This message comes from ${resolution.name} (${personRoleLabels[resolution.role]}${title}), a member of the team. They can approve: ${approves}. Other actions they ask for, except reading, go to the owner for approval; say so briefly when it happens.`;
}

// The team as the channels see it. The business people service registers a loader at startup; inbound messages load it fresh, and delivery checks use the last loaded copy.
export type TeamRoster = { people: Person[]; settings: TeamSettings };

let rosterLoader: (() => Promise<TeamRoster>) | undefined;
let roster: TeamRoster = { people: [], settings: defaultTeamSettings };
// Telegram members saved by @username, remembered by numeric id once they write.
const telegramIds = new Map<string, { personId: string; username: string }>();

export function registerTeamRoster(load: (() => Promise<TeamRoster>) | undefined) {
  rosterLoader = load;
  if (!load) {
    roster = { people: [], settings: defaultTeamSettings };
    telegramIds.clear();
  }
}

export async function loadTeamRoster() {
  if (rosterLoader) roster = await rosterLoader();
  return roster;
}

export function cachedTeamRoster() {
  return roster;
}

function rememberedTelegram(people: Person[], id: string): Resolution {
  const known = telegramIds.get(normalizeTelegram(id));
  const person = known && allowlist(people).find((candidate) => candidate.id === known.personId);
  if (!person || normalizeTelegram(person.telegram) !== known.username) return { kind: 'unknown' };
  return teamMemberById(people, person.id);
}

// Resolves a sender against the last loaded team without touching the database.
export function cachedTeamMember(sender: Sender): Resolution {
  const found = resolveSender(roster.people, sender);
  if (found.kind === 'member' || sender.channel !== 'telegram') return found;
  return rememberedTelegram(roster.people, sender.id);
}

// What to do with a message from someone who is not the paired owner, using a fresh copy of the team.
export async function teamInbound(
  sender: Sender,
): Promise<{ resolution: Resolution; policy: InboundPolicy }> {
  const current = await loadTeamRoster();
  const resolution = resolveSender(current.people, sender);
  if (resolution.kind === 'member' && sender.channel === 'telegram' && sender.username) {
    const person = current.people.find((candidate) => candidate.id === resolution.personId);
    if (person && !/^-?\d+$/.test(person.telegram.trim()))
      telegramIds.set(normalizeTelegram(sender.id), {
        personId: person.id,
        username: normalizeTelegram(person.telegram),
      });
  }
  const known = resolution.kind === 'member' ? resolution : cachedTeamMember(sender);
  return { resolution: known, policy: inboundPolicy(current.people, known, current.settings) };
}

// The team member a stored person id points to, or unknown when they left or lost chat access.
export function teamMemberById(people: Person[], personId: string): Resolution {
  const person = allowlist(people).find((candidate) => candidate.id === personId);
  if (!person) return { kind: 'unknown' };
  return {
    kind: 'member',
    personId: person.id,
    name: person.name,
    jobTitle: person.jobTitle,
    role: person.role,
    approves: person.approves,
  };
}

// What a team member reads instead of the confirmation when an action waits for the owner.
export const ownerApprovalNote =
  'Esto necesita la aprobación del dueño del negocio, así que quedó pendiente para que lo revise.';
