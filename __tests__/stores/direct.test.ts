// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  insertOutboundDirect,
  listDirect,
  saveIncomingDirect,
} from '../../src/data/direct';
import { listPeople } from '../../src/data/people';
import type { Db } from '../../src/data/schema';
import { decodeChat } from '../../src/domain/docs';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { attachDirect, useDirect } from '../../src/stores/direct';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const settle = async () => {
  for (let i = 0; i < 12; i++) await new Promise<void>(r => setImmediate(r));
};
const direct = () => useDirect.getState();
const unreadTotal = () =>
  direct().inbox.reduce((sum, row) => sum + row.unread, 0);

let db: Db;
let me: FakeMeshService;
let stranger: FakeMeshService;

let network: FakeMeshNetwork;

beforeEach(async () => {
  db = await migratedMemoryDb();
  network = new FakeMeshNetwork();
  me = network.createDevice('off1me');
  stranger = network.createDevice('off1stranger');
  me.setDirectSink(async d => saveIncomingDirect(db, d));
  configureServices({ mesh: me, db: Promise.resolve(db) });
  useDirect.getState().reset();
  attachDirect();
  await me.startSync();
  await stranger.startSync();
});

test('a stranger nearby messages you while you are elsewhere: a conversation, unread, and they join People', async () => {
  await stranger.sendDirect('off1me', 'Is that Middlemarch?');
  await settle();
  expect(direct().inbox).toEqual([
    expect.objectContaining({
      kind: 'direct',
      id: 'off1stranger',
      last: 'Is that Middlemarch?',
      unread: 1,
    }),
  ]);
  expect(unreadTotal()).toBe(1);
  expect((await listPeople(db)).map(p => p.address)).toContain('off1stranger');
});

test('opening the conversation shows it and marks it read', async () => {
  await stranger.sendDirect('off1me', 'Hi');
  await settle();
  await direct().open('off1stranger');
  expect(direct().messages.map(m => m.text)).toEqual(['Hi']);
  expect(unreadTotal()).toBe(0);
});

test('a message that arrives while the conversation is open shows at once, already read', async () => {
  await direct().open('off1stranger');
  await stranger.sendDirect('off1me', 'Hello?');
  await settle();
  expect(direct().messages.map(m => m.text)).toEqual(['Hello?']);
  expect(unreadTotal()).toBe(0);
});

test('sending stores first, wraps the text, reaches them, and ends delivered', async () => {
  const received: string[] = [];
  stranger.on('direct_received', e => received.push(e.body));
  await direct().open('off1stranger');
  await direct().send('  Yes, chapter 9  ');
  await settle();
  expect(decodeChat(received[0]!)).toEqual({ v: 1, text: 'Yes, chapter 9', page: 0 });
  expect(direct().messages).toEqual([
    expect.objectContaining({ text: 'Yes, chapter 9', sender: 'off1me', status: 'delivered' }),
  ]);
});

test('an empty message sends nothing', async () => {
  const send = jest.spyOn(me, 'sendDirect');
  await direct().open('off1stranger');
  await direct().send('   ');
  expect(send).not.toHaveBeenCalled();
});

test('a reply carries a quote of the message it answers', async () => {
  const received: string[] = [];
  stranger.on('direct_received', e => received.push(e.body));
  await stranger.sendDirect('off1me', 'Which edition?');
  await settle();
  await direct().open('off1stranger');
  await direct().send('Penguin', { replyTo: direct().messages[0]! });
  await settle();
  expect(decodeChat(received[0]!).quote).toEqual({
    sender: 'off1stranger',
    text: 'Which edition?',
  });
});

test('a send that fails is marked failed and kept', async () => {
  jest.spyOn(me, 'sendDirect').mockRejectedValueOnce(new Error('down'));
  await direct().open('off1stranger');
  await expect(direct().send('Hello')).rejects.toThrow('down');
  expect(direct().messages[0]).toMatchObject({ text: 'Hello', status: 'failed' });
});

test('blocking drops their messages and takes them out of the inbox; unblocking lets them back', async () => {
  await stranger.sendDirect('off1me', 'Buy now');
  await settle();
  await direct().block('off1stranger');
  expect(direct().inbox).toEqual([]);
  expect(direct().blocked).toEqual(['off1stranger']);
  await stranger.sendDirect('off1me', 'Buy now!!');
  await settle();
  expect(await listDirect(db, 'off1stranger')).toHaveLength(1);
  await direct().unblock('off1stranger');
  await stranger.sendDirect('off1me', 'Sorry');
  await settle();
  expect(direct().inbox[0]).toMatchObject({ last: 'Sorry' });
});

test('deleting a conversation clears it from this phone only', async () => {
  await stranger.sendDirect('off1me', 'Hi');
  await settle();
  await direct().remove('off1stranger');
  expect(direct().inbox).toEqual([]);
  expect(await listDirect(db, 'off1stranger')).toEqual([]);
});

test('before the phone knows its own address, the inbox is not counted (your own messages would count as unread)', async () => {
  await stranger.sendDirect('off1me', 'Hi');
  await settle();
  const before = direct().inbox;
  jest.spyOn(me, 'address').mockReturnValue(null);
  await direct().refresh();
  expect(direct().inbox).toBe(before);
});

test("a message held for them reads Sends when they're nearby, and a late Sent never undoes Delivered (2026-12-05)", async () => {
  jest.spyOn(me, 'sendDirect').mockResolvedValue('sdk1');
  await direct().open('off1stranger');
  await direct().send('hi');
  me.emit({ type: 'chat_status', messageId: 'sdk1', status: 'waiting' });
  await settle();
  expect(direct().messages[0].status).toBe('waiting');
  me.emit({ type: 'chat_status', messageId: 'sdk1', status: 'delivered' });
  await settle();
  me.emit({ type: 'chat_status', messageId: 'sdk1', status: 'sent' });
  me.emit({ type: 'chat_status', messageId: 'sdk1', status: 'waiting' });
  await settle();
  await direct().reload();
  expect(direct().messages[0].status).toBe('delivered');
});

describe('taking back a message', () => {
  const heard: string[] = [];
  beforeEach(() => {
    heard.length = 0;
    stranger.on('direct_received', e => heard.push(decodeChat(e.body).text));
  });

  test('one still on this phone goes from the chat and never arrives', async () => {
    network.partition(['off1me'], ['off1stranger']);
    await direct().open('off1stranger');
    await direct().send('Keep this');
    await direct().send('Not this');
    // By its words: two sent in one millisecond may be listed either way round.
    const wrong = direct().messages.find(m => m.text === 'Not this');
    expect(await direct().takeBack(wrong!.id)).toBe(true);
    expect(direct().messages.map(m => m.text)).toEqual(['Keep this']);
    expect(direct().inbox[0]!.last).toBe('Keep this');
    network.heal();
    await settle();
    expect(heard).toEqual(['Keep this']);
  });

  test('one that arrived meanwhile stays', async () => {
    network.partition(['off1me'], ['off1stranger']);
    await direct().open('off1stranger');
    await direct().send('There already');
    const [message] = direct().messages;
    network.heal();
    await settle();
    expect(await direct().takeBack(message!.id)).toBe(false);
    expect(direct().messages).toHaveLength(1);
  });

  test('a made-up person’s goes without asking the mesh', async () => {
    await insertOutboundDirect(db, {
      id: 'd1',
      peer: 'demo1marlow',
      sender: 'off1me',
      text: 'Hi',
      replyTo: null,
      quote: null,
      ts: 1,
      status: 'waiting',
      spoiler: false,
    });
    const cancel = jest.spyOn(me, 'cancelMessage');
    await direct().open('demo1marlow');
    expect(await direct().takeBack('d1')).toBe(true);
    expect(cancel).not.toHaveBeenCalled();
    expect(await listDirect(db, 'demo1marlow')).toEqual([]);
  });
});
