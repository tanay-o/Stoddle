// SPDX-License-Identifier: AGPL-3.0-or-later
import { listBloom } from '../../src/data/bloom';
import { saveIncomingChat } from '../../src/data/messages';
import { addCircle } from '../../src/data/circles';
import type { Db } from '../../src/data/schema';
import { decodeChat, encodeChat } from '../../src/domain/docs';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { WAITING_AFTER_MS, attachChat, useChat } from '../../src/stores/chat';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const settle = () => new Promise<void>(resolve => setImmediate(() => resolve()));
const flushAll = async () => {
  for (let i = 0; i < 12; i++) await settle();
};
const chat = () => useChat.getState();
const envelope = (text: string, page: number) => encodeChat({ v: 1, text, page });

let db: Db;
let me: FakeMeshService;
let peer: FakeMeshService;
let circle: string;

beforeEach(async () => {
  db = await migratedMemoryDb();
  const network = new FakeMeshNetwork();
  me = network.createDevice('off1me');
  peer = network.createDevice('off1peer');
  me.setChatSink(async c => saveIncomingChat(db, c));
  configureServices({ mesh: me, db: Promise.resolve(db) });
  attachCircles();
  attachChat();
  useChat.setState({ circleId: null, bookId: null, messages: [], readerPage: 0, unread: {} });
  useCircles.setState({ circles: [], activeCircleId: null, requests: [], alarms: {} });
  await me.startSync();
  await peer.startSync();
  circle = await me.createCircle('Club');
  await me.invite(circle, 'off1peer');
  await addCircle(db, circle, 'Club', 1);
});

test('send stores first, wraps the text in an envelope, and fans out', async () => {
  const received: string[] = [];
  peer.on('chat_received', e => received.push(e.body));
  await chat().open(circle);
  await chat().send(' hello ', { chapter: 'Part One' });
  await flushAll();

  expect(decodeChat(received[0])).toEqual({ v: 1, text: 'hello', page: 0, chapter: 'Part One' });
  expect(chat().messages).toEqual([
    expect.objectContaining({ text: 'hello', sender: 'off1me', chapter: 'Part One', status: 'delivered' }),
  ]);
});

test('an empty message sends nothing', async () => {
  const send = jest.spyOn(me, 'sendChat');
  await chat().open(circle);
  await chat().send('   ');
  expect(send).not.toHaveBeenCalled();
});

describe('delivery status', () => {
  async function sendWithIds(ids: string[]) {
    jest.spyOn(me, 'sendChat').mockResolvedValue(ids);
    await chat().open(circle);
    await chat().send('hi');
  }
  const status = () => chat().messages[0].status;
  const emit = async (messageId: string, s: 'sent' | 'delivered' | 'failed') => {
    me.emit({ type: 'chat_status', messageId, status: s });
    await flushAll();
  };

  test('is sent once queued', async () => {
    await sendWithIds(['a', 'b']);
    expect(status()).toBe('sent');
  });

  test('is delivered on the first ack, and a later failure does not undo it', async () => {
    await sendWithIds(['a', 'b']);
    await emit('a', 'delivered');
    expect(status()).toBe('delivered');
    await emit('b', 'failed');
    expect(status()).toBe('delivered');
  });

  test('stays sent while only some recipients have failed', async () => {
    await sendWithIds(['a', 'b']);
    await emit('a', 'failed');
    expect(status()).toBe('sent');
  });

  test('is failed once every recipient has failed', async () => {
    await sendWithIds(['a', 'b']);
    await emit('a', 'failed');
    await emit('b', 'failed');
    expect(status()).toBe('failed');
  });

  test('applies an ack that arrives before sendChat returns', async () => {
    await chat().open(circle);
    jest.spyOn(me, 'sendChat').mockImplementation(async () => {
      me.emit({ type: 'chat_status', messageId: 'a', status: 'delivered' });
      await flushAll();
      return ['a'];
    });
    await chat().send('hi');
    await flushAll();
    await chat().reload();
    expect(status()).toBe('delivered');
  });

  test("reads Sends when they're nearby while nobody can take it, then Sent and Delivered (2026-12-05)", async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      let resolve: (ids: string[]) => void = () => {};
      jest
        .spyOn(me, 'sendChat')
        .mockImplementation(() => new Promise<string[]>(r => (resolve = r)));
      await chat().open(circle);
      const sending = chat().send('hi');
      await flushAll();
      expect(status()).toBe('pending');
      jest.advanceTimersByTime(WAITING_AFTER_MS);
      await flushAll();
      expect(status()).toBe('waiting');
      resolve(['a']);
      await sending;
      expect(status()).toBe('sent');
      await emit('a', 'delivered');
      expect(status()).toBe('delivered');
    } finally {
      jest.useRealTimers();
    }
  });

  test('a quick send never reads waiting', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      await sendWithIds(['a']);
      jest.advanceTimersByTime(WAITING_AFTER_MS);
      await flushAll();
      await chat().reload();
      expect(status()).toBe('sent');
    } finally {
      jest.useRealTimers();
    }
  });

  test('is failed when the send itself throws', async () => {
    jest.spyOn(me, 'sendChat').mockRejectedValue(new Error('nope'));
    await chat().open(circle);
    await expect(chat().send('hi')).rejects.toThrow('nope');
    expect(status()).toBe('failed');
  });
});

describe('receiving', () => {
  test('a message is stored, decoded and shown', async () => {
    await chat().open(circle);
    await peer.sendChat(circle, envelope('from page 40', 40));
    await flushAll();
    expect(chat().messages).toEqual([expect.objectContaining({ text: 'from page 40', page: 40, sender: 'off1peer' })]);
  });

  test('non-JSON renders as plain text at page 0', async () => {
    await chat().open(circle);
    await peer.sendChat(circle, 'just words');
    await flushAll();
    expect(chat().messages[0]).toMatchObject({ text: 'just words', page: 0 });
  });

  test('a duplicate id is stored once', async () => {
    const message = { messageId: 'x', circle, sender: 'off1peer', body: envelope('a', 1), ts: 5, lamport: null };
    expect(await saveIncomingChat(db, message)).toBe(true);
    expect(await saveIncomingChat(db, message)).toBe(false);
    await chat().open(circle);
    expect(chat().messages).toHaveLength(1);
  });

  test('history survives a store reset', async () => {
    await chat().open(circle);
    await peer.sendChat(circle, envelope('keep me', 1));
    await flushAll();
    useChat.setState({ circleId: null, bookId: null, messages: [], readerPage: 0, unread: {} });
    await chat().open(circle);
    expect(chat().messages.map(m => m.text)).toEqual(['keep me']);
  });

  test('messages come back in sender-time order', async () => {
    await saveIncomingChat(db, { messageId: 'b', circle, sender: 'off1peer', body: envelope('later', 1), ts: 20, lamport: null });
    await saveIncomingChat(db, { messageId: 'a', circle, sender: 'off1peer', body: envelope('earlier', 1), ts: 10, lamport: null });
    await chat().open(circle);
    expect(chat().messages.map(m => m.text)).toEqual(['earlier', 'later']);
  });
});

describe('unread counts', () => {
  const unread = () => useCircles.getState().circles[0]?.unread;

  test('count messages while the circle is closed, and clear on opening', async () => {
    await peer.sendChat(circle, envelope('one', 1));
    await peer.sendChat(circle, envelope('two', 1));
    await flushAll();
    expect(unread()).toBe(2);
    await chat().open(circle);
    expect(unread()).toBe(0);
  });

  test('a late arrival with an old timestamp still counts as unread', async () => {
    await chat().open(circle);
    await peer.sendChat(circle, envelope('now', 1));
    await flushAll();
    chat().close();
    await saveIncomingChat(db, { messageId: 'old', circle, sender: 'off1peer', body: envelope('old', 1), ts: 1, lamport: null });
    await useCircles.getState().refresh();
    expect(unread()).toBe(1);
  });
});

describe('spoiler page', () => {
  test('uses your own current page', async () => {
    await me.mapSet(circle, 'p.off1me', 'now', 'page', { kind: 'int', value: 120 });
    await chat().open(circle);
    expect(chat().readerPage).toBe(120);
    const sent: string[] = [];
    peer.on('chat_received', e => sent.push(e.body));
    await chat().send('hello');
    await flushAll();
    expect(decodeChat(sent[0]).page).toBe(120);
  });

  test('a reply quoting a later message carries that later page', async () => {
    await chat().open(circle);
    await peer.sendChat(circle, envelope('the twist is that', 300));
    await flushAll();
    const sent: string[] = [];
    peer.on('chat_received', e => sent.push(e.body));
    await chat().send('wow', { replyTo: chat().messages[0] });
    await flushAll();
    const body = decodeChat(sent[0]);
    expect(body.page).toBe(300);
    expect(body.quote).toEqual({ sender: 'off1peer', text: 'the twist is that' });
  });
});

describe('a chat per book', () => {
  const bookEnvelope = (text: string, page: number, book: string, spoiler = false) =>
    encodeChat({ v: 1, text, page, book, ...(spoiler ? { spoiler: true as const } : {}) });

  test("a book's chat holds its own messages; the circle chat keeps the rest, old phones' too", async () => {
    await peer.sendChat(circle, bookEnvelope('about Emma', 1, 'emma'));
    await peer.sendChat(circle, envelope('from a 0.9.1 phone', 1));
    await flushAll();
    await chat().open(circle, 'emma');
    expect(chat().messages.map(m => m.text)).toEqual(['about Emma']);
    expect(chat().messages[0].bookId).toBe('emma');
    await chat().open(circle);
    expect(chat().messages.map(m => m.text)).toEqual(['from a 0.9.1 phone']);
  });

  test('sending in a book chat tags the book, and a spoiler flag goes with it', async () => {
    const sent: string[] = [];
    peer.on('chat_received', e => sent.push(e.body));
    await chat().open(circle, 'emma');
    await chat().send('the ending!', { spoiler: true });
    await flushAll();
    expect(decodeChat(sent[0])).toEqual({ v: 1, text: 'the ending!', page: 0, book: 'emma', spoiler: true });
    expect(chat().messages[0]).toMatchObject({ bookId: 'emma', spoiler: true });
    await chat().open(circle);
    await chat().send('hello all');
    await flushAll();
    expect(decodeChat(sent[1])).toEqual({ v: 1, text: 'hello all', page: 0 });
  });

  test("the spoiler guard follows the chat's book", async () => {
    await me.mapSet(circle, 'p.off1me', 'now', 'page', { kind: 'int', value: 120 });
    await me.mapSet(circle, 'p.off1me', 'now.emma', 'page', { kind: 'int', value: 40 });
    await chat().open(circle, 'emma');
    expect(chat().readerPage).toBe(40);
    await chat().open(circle);
    expect(chat().readerPage).toBe(120);
  });

  test('unread is counted per chat; opening one clears only that one', async () => {
    useCircles.setState({ activeCircleId: circle });
    await peer.sendChat(circle, bookEnvelope('one', 1, 'emma'));
    await peer.sendChat(circle, bookEnvelope('two', 1, 'emma'));
    await peer.sendChat(circle, envelope('three', 1));
    await flushAll();
    await chat().refreshUnread();
    expect(chat().unread).toEqual({ emma: 2, '': 1 });
    expect(useCircles.getState().circles[0].unread).toBe(3);
    await chat().open(circle, 'emma');
    expect(chat().unread).toEqual({ '': 1 });
    expect(useCircles.getState().circles[0].unread).toBe(1);
  });

  test('unread from before 0.9.2 carries over: what was read stays read in every chat', async () => {
    await peer.sendChat(circle, envelope('read before', 1));
    await flushAll();
    await db.execute('UPDATE rooms SET last_read = (SELECT MAX(rowid) FROM messages)');
    await peer.sendChat(circle, bookEnvelope('new', 1, 'emma'));
    await flushAll();
    await useCircles.getState().refresh();
    expect(useCircles.getState().circles[0].unread).toBe(1);
  });
});

test('each message sent pays 1 Bloom, ten a day', async () => {
  await chat().open(circle);
  for (let i = 0; i < 12; i++) await chat().send(`hi ${i}`);
  const chats = (await listBloom(db)).filter(r => r.kind === 'chat');
  expect(chats).toHaveLength(10);
  expect(chats.reduce((sum, r) => sum + r.amount, 0)).toBe(10);
});
