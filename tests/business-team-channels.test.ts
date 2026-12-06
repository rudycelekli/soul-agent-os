import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import Fastify from 'fastify';
import pg from 'pg';
import type { InboundMessage } from '../src/ports/messaging.ts';
import { createChatSdkTransport } from '../src/providers/chat-sdk/index.ts';
import { createWhatsAppLinkedTransport } from '../src/providers/chat-sdk/whatsapp.ts';
import {
  genericReply,
  ownerApprovalNote,
  registerTeamRoster,
} from '../src/shared/business-governance.ts';
import { personSchema, type Person } from '../src/shared/business-people.ts';
import { teamApprovalReason } from '../src/server/business-team.ts';

const telegramEnvironment = {
  TELEGRAM_ENABLED: 'true',
  TELEGRAM_BOT_TOKEN: '987:fixture-not-live',
  TELEGRAM_WEBHOOK_SECRET_TOKEN: 'fixture-webhook-secret-32-characters',
  TELEGRAM_ALLOWED_USER_ID: '123456',
};

test(
  'Telegram team members talk with Soul without answering confirmations, and the trust check follows their role',
  { skip: !process.env.TEST_DATABASE_URL, timeout: 60_000 },
  async (t) => {
    const schema = `test_business_team_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.href;
    const { initializeDatabase, pool } = await import('../src/server/db.ts');
    const { ownerId } = await import('../src/server/config.ts');
    const { activeThread } = await import('../src/server/thread.ts');
    const { createChannels } = await import('../src/server/channels.ts');
    const { createBusinessPeople } = await import('../src/server/business-people.ts');
    await initializeDatabase();
    t.after(async () => {
      registerTeamRoster(undefined);
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });

    const sent: Array<{ chat: string; text: string }> = [];
    t.mock.method(
      globalThis,
      'fetch',
      async (input: string | URL | Request, init?: RequestInit) => {
        const target = input instanceof Request ? input.url : String(input);
        if (target.endsWith('/getMe'))
          return Response.json({
            ok: true,
            result: { id: 987, is_bot: true, first_name: 'Fixture', username: 'fixture_bot' },
          });
        if (target.endsWith('/sendMessage')) {
          const body = JSON.parse(String(init?.body));
          sent.push({
            chat: String(body.chat_id),
            text: String(body.text).replace(/\\([^\p{L}\p{N}\s])/gu, '$1'),
          });
          return Response.json({
            ok: true,
            result: {
              message_id: sent.length + 500,
              date: Math.floor(Date.now() / 1000),
              chat: { id: Number(body.chat_id), type: 'private' },
              text: 'Fixture accepted',
            },
          });
        }
        return Response.json({ ok: true, result: true });
      },
    );

    const people = createBusinessPeople({ pool, ownerId });
    await people.initialize();
    const carmen = await people.create(
      {
        kind: 'member',
        name: 'Carmen Reyes',
        role: 'collaborator',
        telegram: '@carmen_r',
        chatAccess: true,
      },
      'owner',
    );
    await people.create(
      {
        kind: 'member',
        name: 'Pedro Soto',
        role: 'approver',
        approves: ['payments'],
        telegram: '555',
        chatAccess: true,
      },
      'owner',
    );

    const verifications: string[] = [];
    const commands: string[] = [];
    const answers: string[] = [];
    const app = Fastify();
    const channels = await createChannels(pool, {
      ownerId,
      transport: createChatSdkTransport(pool, telegramEnvironment),
      subscribe: () => () => {},
      intervalMs: 600_000,
      acceptVerification: async (text) => {
        verifications.push(text);
        return undefined;
      },
      commandReply: async (command) => {
        commands.push(command);
        const reply = { text: 'Fixture command', attachments: [] };
        // Works with both commandReply shapes: the reply itself, or a composer that returns it.
        return Object.assign(async () => reply, reply);
      },
      answer: async (text) => {
        answers.push(text);
        return undefined;
      },
      submit: async (text, sourceId, client, channel, messageId) => {
        const thread = await activeThread(client, ownerId);
        const turnId = randomUUID();
        await client.query(
          "INSERT INTO turns(id,owner_id,thread_id,source,source_id,message_id,prompt,channel) VALUES($1,$2,$3,'user',$4,$5,$6,$7)",
          [turnId, ownerId, thread.id, sourceId, messageId, text, channel],
        );
        await client.query(
          "INSERT INTO messages(id,owner_id,role,text,thread_id,turn_id) VALUES($1,$2,'user',$3,$4,$5)",
          [messageId, ownerId, text, thread.id, turnId],
        );
        return turnId;
      },
    });
    channels.registerRoutes(app);
    t.after(() => channels.close?.());

    let update = 0;
    const write = async (from: number, text: string, username?: string) => {
      update++;
      const response = await app.inject({
        method: 'POST',
        url: '/api/webhooks/telegram',
        headers: {
          'content-type': 'application/json',
          'x-telegram-bot-api-secret-token': telegramEnvironment.TELEGRAM_WEBHOOK_SECRET_TOKEN,
        },
        payload: {
          update_id: update,
          message: {
            message_id: update,
            date: Math.floor(Date.now() / 1000),
            text,
            from: {
              id: from,
              is_bot: false,
              first_name: 'Fixture',
              ...(username ? { username } : {}),
            },
            chat: { id: from, type: 'private' },
          },
        },
      });
      assert.equal(response.statusCode, 200);
      await channels.drain();
    };
    const latest = async (senderId: string) =>
      (
        await pool.query<{ text: string; message_id: string; turn_id: string }>(
          `SELECT m.text,i.message_id,i.turn_id FROM channel_inbox i JOIN messages m ON m.id=i.message_id
           WHERE i.sender_id=$1 ORDER BY i.created_at DESC LIMIT 1`,
          [senderId],
        )
      ).rows[0];
    const reply = async (turnId: string, text: string) => {
      const id = randomUUID();
      await pool.query(
        "INSERT INTO messages(id,owner_id,role,text,thread_id,turn_id) VALUES($1,$2,'assistant',$3,(SELECT thread_id FROM turns WHERE id=$4),$4)",
        [id, ownerId, text, turnId],
      );
      return id;
    };

    await write(123456, 'Hola, soy el dueño');
    const owner = await latest('123456');
    assert.equal(owner?.text, 'Hola, soy el dueño');
    assert.deepEqual(answers, ['Hola, soy el dueño']);

    // A member's "sí" is an ordinary message: it never answers the owner's confirmations.
    await write(777, 'sí', 'carmen_r');
    const yes = await latest('777');
    assert.match(yes!.text, /Carmen Reyes \(Collaborator\)/);
    assert.match(yes!.text, /\n\nsí$/);
    assert.deepEqual(verifications, []);
    assert.deepEqual(answers, ['Hola, soy el dueño']);
    const recorded = await pool.query(
      'SELECT person_id FROM business_team_inbound WHERE owner_id=$1 AND message_id=$2',
      [ownerId, yes!.message_id],
    );
    assert.equal(recorded.rows[0]?.person_id, carmen.id);

    // Commands stay with the owner.
    await write(777, '/memory', 'carmen_r');
    await write(777, '/clear', 'carmen_r');
    assert.deepEqual(commands, []);
    assert.match((await latest('777'))!.text, /\/clear$/);

    // Strangers get nothing by default, and the owner is not told.
    await write(999, 'Hola, ¿cuánto cuesta?');
    assert.equal(await latest('999'), undefined);
    assert.deepEqual(sent, []);

    // With the restriction on, they get the fixed reply once a day.
    await people.saveSettings({ restrictToAllowlist: true });
    await write(999, 'Hola otra vez');
    await write(999, '¿Hay alguien?');
    assert.equal(await latest('999'), undefined);
    assert.deepEqual(sent, [{ chat: '999', text: genericReply }]);
    sent.length = 0;

    // Replies go to whoever asked; the owner's replies never reach a member.
    await reply(yes!.turn_id, 'Hola Carmen');
    await reply(owner!.turn_id, 'Hola dueño');
    await channels.drain();
    assert.deepEqual(sent.map(({ chat, text }) => [chat, text]).sort(), [
      ['123456', 'Hola dueño'],
      ['777', 'Hola Carmen'],
    ]);
    sent.length = 0;

    // A member sees a short note instead of the owner's confirmation.
    const confirmation = await reply(yes!.turn_id, '¿Apruebas el reembolso de $50 a Juan?');
    await pool.query(
      `INSERT INTO approvals(id,owner_id,thread_id,turn_id,action,args,confirmation_message_id)
       VALUES($1,$2,(SELECT thread_id FROM turns WHERE id=$3),$3,'STRIPE_CREATE_REFUND','{}',$4)`,
      [randomUUID(), ownerId, yes!.turn_id, confirmation],
    );
    await channels.drain();
    assert.deepEqual(sent, [{ chat: '777', text: ownerApprovalNote }]);

    // The trust check keeps each member within what they can approve.
    await write(555, 'Devuélvele los $50 a Juan');
    const pedro = await latest('555');
    assert.match(pedro!.text, /Pedro Soto \(Approver\)/);
    assert.equal(
      await teamApprovalReason(pool, ownerId, [pedro!.message_id], 'STRIPE_CREATE_REFUND'),
      undefined,
    );
    assert.match(
      (await teamApprovalReason(pool, ownerId, [pedro!.message_id], 'GMAIL_SEND_EMAIL')) ?? '',
      /Pedro Soto.*messages to customers/,
    );
    assert.match(
      (await teamApprovalReason(pool, ownerId, [yes!.message_id], 'STRIPE_CREATE_REFUND')) ?? '',
      /Carmen Reyes.*payments/,
    );
    assert.equal(
      await teamApprovalReason(pool, ownerId, [owner!.message_id], 'STRIPE_CREATE_REFUND'),
      undefined,
    );
    // Someone removed from the team since writing is treated as unknown.
    await people.remove(carmen.id, carmen.revision);
    assert.match(
      (await teamApprovalReason(pool, ownerId, [yes!.message_id], 'GOOGLEDRIVE_FIND_FILE')) ?? '',
      /not in the team/,
    );
    sent.length = 0;
    await write(777, 'Sigo aquí', 'carmen_r');
    assert.deepEqual(sent, [{ chat: '777', text: genericReply }]);
  },
);

test('WhatsApp team members write to the business number; strangers get nothing unless restricted', async (t) => {
  type Factory = NonNullable<Parameters<typeof createWhatsAppLinkedTransport>[0]['createSocket']>;
  const member = (input: Parameters<typeof personSchema.parse>[0]): Person => ({
    ...personSchema.parse(input),
    id: randomUUID(),
    revision: randomUUID(),
    addedBy: 'owner',
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
  });
  let settings = { restrictToAllowlist: false };
  registerTeamRoster(async () => ({
    people: [
      member({
        name: 'Carmen Reyes',
        role: 'collaborator',
        whatsapp: '+56 9 1234 5678',
        chatAccess: true,
      }),
    ],
    settings,
  }));
  t.after(() => registerTeamRoster(undefined));

  const events = new EventEmitter();
  const outgoing: Array<{ jid: string; text: string }> = [];
  const transport = createWhatsAppLinkedTransport({
    allowedNumber: '12025550101',
    store: {
      open: async () => ({
        get: async () => undefined,
        set: async () => {},
        clear: async () => {},
        close: async () => {},
      }),
    },
    createSocket: () =>
      ({
        ev: events,
        user: { id: '12025550102:1@s.whatsapp.net' },
        signalRepository: {
          lidMapping: { getPNForLID: async () => null, getLIDForPN: async () => null },
        },
        sendMessage: async (
          jid: string,
          content: { text: string },
          options: { messageId: string },
        ) => {
          outgoing.push({ jid, text: content.text });
          return { key: { id: options.messageId } };
        },
        sendPresenceUpdate: async () => {},
        end: () => {},
      }) as unknown as ReturnType<Factory>,
  });
  t.after(() => transport.close());
  await transport.pairing!();
  events.emit('connection.update', { connection: 'open' });

  const upsert = (id: string, remoteJid: string, body: string) =>
    events.emit('messages.upsert', {
      type: 'notify',
      messages: [
        {
          key: { id, remoteJid, fromMe: false },
          messageTimestamp: Math.floor(Date.now() / 1000),
          message: { conversation: body },
        },
      ],
    });
  const accepted: InboundMessage[] = [];
  const accept = async (message: InboundMessage) => {
    accepted.push(message);
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

  upsert('carmen-1', '56912345678@s.whatsapp.net', 'Llegó el pedido de toallas');
  upsert('stranger-1', '56900000000@s.whatsapp.net', 'Hola');
  await settle();
  await transport.poll!(accept);
  assert.deepEqual(
    accepted.map(({ messageId, senderId, threadId }) => ({ messageId, senderId, threadId })),
    [{ messageId: 'carmen-1', senderId: '56912345678', threadId: '56912345678@s.whatsapp.net' }],
  );
  assert.deepEqual([...outgoing], []);

  settings = { restrictToAllowlist: true };
  upsert('stranger-2', '56900000000@s.whatsapp.net', 'Hola de nuevo');
  upsert('stranger-3', '56900000000@s.whatsapp.net', '¿Alguien?');
  await settle();
  await transport.poll!(accept);
  await settle();
  assert.equal(accepted.length, 1);
  assert.deepEqual([...outgoing], [{ jid: '56900000000@s.whatsapp.net', text: genericReply }]);

  // Replies reach the member's chat.
  await transport.post({
    channelId: 'whatsapp',
    accountId: accepted[0]!.accountId,
    threadId: '56912345678@s.whatsapp.net',
    text: 'Gracias Carmen',
  });
  assert.equal(outgoing.at(-1)?.jid, '56912345678@s.whatsapp.net');
});
