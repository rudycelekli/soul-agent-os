import type { Pool, PoolClient } from 'pg';
import {
  actionDecision,
  cachedTeamMember,
  loadTeamRoster,
  ownerApprovalNote,
  senderContext,
  teamMemberById,
  type Resolution,
} from '../shared/business-governance.ts';

// Server side of the team rules: who sent each chat message and whether their request can run under the owner's rules or needs the owner's approval.

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Remembers that a team member wrote this message. Runs inside the channel intake transaction.
export async function recordTeamMessage(
  client: PoolClient,
  ownerId: string,
  messageId: string,
  resolution: Resolution,
) {
  if (resolution.kind !== 'member') return;
  await client.query(
    `INSERT INTO business_team_inbound (owner_id, message_id, person_id) VALUES ($1, $2, $3)
     ON CONFLICT (owner_id, message_id) DO NOTHING`,
    [ownerId, messageId, resolution.personId],
  );
}

// The reason the owner must approve an action requested in these messages, or undefined when none of them came from a team member, or every member who asked can approve it.
export async function teamApprovalReason(
  pool: Pick<Pool, 'query'>,
  ownerId: string,
  messageIds: string[],
  action: string,
): Promise<string | undefined> {
  const ids = [...new Set(messageIds)].filter((id) => uuid.test(id));
  if (!ids.length) return undefined;
  let rows: Array<{ person_id: string }>;
  try {
    rows = (
      await pool.query<{ person_id: string }>(
        'SELECT person_id FROM business_team_inbound WHERE owner_id = $1 AND message_id = ANY($2::uuid[])',
        [ownerId, ids],
      )
    ).rows;
  } catch (cause) {
    // Without the business features there are no team messages.
    if ((cause as { code?: string }).code === '42P01') return undefined;
    throw cause;
  }
  if (!rows.length) return undefined;
  const { people } = await loadTeamRoster();
  for (const row of rows) {
    // A member who left the team since writing is treated as an unknown contact.
    const result = actionDecision(teamMemberById(people, row.person_id), action);
    if (result.decision === 'owner_approval') return result.reason;
  }
  return undefined;
}

type Identity = { provider: string; account_id: string; sender_id: string };
type LinkedChannel = {
  id: string;
  status: string;
  accountId?: string;
  allowedSenderIds: readonly string[];
};

export function teamChannels(options: {
  pool: Pick<Pool, 'query'>;
  ownerId: string;
  ownerPermitted: (row: Identity) => boolean;
  channels: () => readonly LinkedChannel[];
  conversationChannel: (row: Identity) => string;
}) {
  const { pool, ownerId, ownerPermitted } = options;
  function member(row: Identity): Resolution {
    if (row.provider !== 'whatsapp' && row.provider !== 'telegram') return { kind: 'unknown' };
    if (ownerPermitted(row)) return { kind: 'unknown' };
    const linked = options
      .channels()
      .some(
        (channel) =>
          channel.id === row.provider &&
          channel.status === 'configured' &&
          channel.accountId === row.account_id &&
          channel.allowedSenderIds.length > 0,
      );
    return linked
      ? cachedTeamMember({ channel: row.provider, id: row.sender_id })
      : { kind: 'unknown' };
  }
  return {
    member,
    async load(row: Identity) {
      if (!ownerPermitted(row)) await loadTeamRoster();
    },
    prefix(resolution: Resolution, text: string) {
      return resolution.kind === 'member' ? `[${senderContext(resolution)}]\n\n${text}` : text;
    },
    record(client: PoolClient, messageId: string, resolution: Resolution) {
      return recordTeamMessage(client, ownerId, messageId, resolution);
    },
    async delivery(row: Identity & { message_id: string }): Promise<{
      reason?: string;
      note?: string;
    }> {
      if (ownerPermitted(row)) return {};
      const turn = (
        await pool.query<{ channel: string | null }>(
          `SELECT u.channel FROM messages m JOIN turns u ON u.id=m.turn_id AND u.owner_id=m.owner_id
           WHERE m.id=$1 AND m.owner_id=$2`,
          [row.message_id, ownerId],
        )
      ).rows[0];
      if (turn?.channel !== options.conversationChannel(row))
        return { reason: 'team_member_private' };
      if (!(await pool.query("SELECT to_regclass('approvals') AS name")).rows[0]?.name) return {};
      const approval = await pool.query(
        'SELECT 1 FROM approvals WHERE owner_id=$1 AND confirmation_message_id=$2',
        [ownerId, row.message_id],
      );
      return approval.rowCount ? { note: ownerApprovalNote } : {};
    },
  };
}
