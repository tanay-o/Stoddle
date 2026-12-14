// SPDX-License-Identifier: AGPL-3.0-or-later
import { addCircle } from '../../src/data/circles';
import {
  deleteConversation,
  inbox,
  insertOutboundDirect,
  isBlocked,
  listDirect,
  markDirectRead,
  saveIncomingDirect,
  setBlocked,
} from '../../src/data/direct';
import { saveIncomingChat } from '../../src/data/messages';
import { recordName } from '../../src/data/people';
import { encodeChat } from '../../src/domain/docs';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const ME = 'off1me';

const direct = (id: string, sender: string, text: string, ts: number, spoiler = false) => ({
  messageId: id,
  sender,
  body: encodeChat({ v: 1, text, page: 0, ...(spoiler ? { spoiler: true } : {}) }),
  ts,
});

test('a direct message is stored once, under the person it came from', async () => {
  const db = await migratedMemoryDb();
  expect(await saveIncomingDirect(db, direct('d1', 'off1ann', 'Hello', 10))).toBe(true);
  expect(await saveIncomingDirect(db, direct('d1', 'off1ann', 'Hello', 10))).toBe(false);
  const thread = await listDirect(db, 'off1ann');
  expect(thread).toHaveLength(1);
  expect(thread[0]).toMatchObject({ id: 'd1', sender: 'off1ann', text: 'Hello', peer: 'off1ann' });
});

test('a plain-text body from another app still reads as text', async () => {
  const db = await migratedMemoryDb();
  await saveIncomingDirect(db, { messageId: 'd1', sender: 'off1ann', body: 'just words', ts: 1 });
  expect((await listDirect(db, 'off1ann'))[0]!.text).toBe('just words');
});

test('a blocked person’s messages are dropped', async () => {
  const db = await migratedMemoryDb();
  await setBlocked(db, 'off1spam', true, 5);
  expect(await isBlocked(db, 'off1spam')).toBe(true);
  expect(await saveIncomingDirect(db, direct('d1', 'off1spam', 'Buy now', 10))).toBe(false);
  expect(await listDirect(db, 'off1spam')).toEqual([]);
  await setBlocked(db, 'off1spam', false, 6);
  expect(await saveIncomingDirect(db, direct('d2', 'off1spam', 'Sorry', 11))).toBe(true);
});

test('your own messages sit in the same thread, oldest first', async () => {
  const db = await migratedMemoryDb();
  await saveIncomingDirect(db, direct('d1', 'off1ann', 'Hi', 10));
  await insertOutboundDirect(db, {
    id: 'o1',
    peer: 'off1ann',
    sender: ME,
    text: 'Hey!',
    replyTo: null,
    quote: null,
    ts: 20,
    status: 'pending',
    spoiler: false,
  });
  expect((await listDirect(db, 'off1ann')).map(m => m.id)).toEqual(['d1', 'o1']);
});

test('the inbox mixes circles and people, newest first, with unread counts', async () => {
  const db = await migratedMemoryDb();
  await addCircle(db, 'c1', 'Tuesday Readers', 1);
  await recordName(db, 'off1ann', 'Ann', 1);
  await saveIncomingChat(db, {
    messageId: 'c-1',
    circle: 'c1',
    sender: 'off1bob',
    body: encodeChat({ v: 1, text: 'Chapter 3!', page: 0 }),
    ts: 30,
    lamport: null,
  });
  await saveIncomingDirect(db, direct('d1', 'off1ann', 'Hi', 10));
  await saveIncomingDirect(db, direct('d2', 'off1ann', 'Are you there?', 40));
  await saveIncomingDirect(db, direct('d3', 'off1cat', 'Psst', 20, true));

  const rows = await inbox(db, ME);
  expect(rows.map(r => [r.kind, r.id, r.unread])).toEqual([
    ['direct', 'off1ann', 2],
    ['circle', 'c1', 1],
    ['direct', 'off1cat', 1],
  ]);
  expect(rows[0]).toMatchObject({ title: 'Ann', last: 'Are you there?', ts: 40 });
  // Someone never named has no title yet: the screen shows their short address.
  expect(rows[1]).toMatchObject({ title: 'Tuesday Readers', last: 'Chapter 3!' });
  expect(rows[2]).toMatchObject({ title: null, spoiler: true });
});

test('reading a thread clears its unread count, and your own messages never count', async () => {
  const db = await migratedMemoryDb();
  await saveIncomingDirect(db, direct('d1', 'off1ann', 'Hi', 10));
  await markDirectRead(db, 'off1ann');
  await insertOutboundDirect(db, {
    id: 'o1',
    peer: 'off1ann',
    sender: ME,
    text: 'Hey',
    replyTo: null,
    quote: null,
    ts: 20,
    status: 'sent',
    spoiler: false,
  });
  expect((await inbox(db, ME))[0]).toMatchObject({ unread: 0, last: 'Hey' });
  await saveIncomingDirect(db, direct('d2', 'off1ann', 'Again', 30));
  expect((await inbox(db, ME))[0]!.unread).toBe(1);
});

test('a blocked person leaves the inbox, and a deleted conversation is gone', async () => {
  const db = await migratedMemoryDb();
  await saveIncomingDirect(db, direct('d1', 'off1ann', 'Hi', 10));
  await saveIncomingDirect(db, direct('d2', 'off1bob', 'Yo', 11));
  await setBlocked(db, 'off1ann', true, 12);
  expect((await inbox(db, ME)).map(r => r.id)).toEqual(['off1bob']);
  await deleteConversation(db, 'off1bob');
  expect(await inbox(db, ME)).toEqual([]);
  expect(await listDirect(db, 'off1bob')).toEqual([]);
});

test('a circle with no messages is in the inbox with last null', async () => {
  const db = await migratedMemoryDb();
  await addCircle(db, 'c1', 'Night Owls', 5);
  expect(await inbox(db, ME)).toEqual([
    expect.objectContaining({ kind: 'circle', id: 'c1', last: null, lastSender: null, ts: null, unread: 0, joinedAt: 5 }),
  ]);
});

test('empty circles sort after dated rows, newest joined first', async () => {
  const db = await migratedMemoryDb();
  await addCircle(db, 'c5', 'Five', 5);
  await addCircle(db, 'c9', 'Nine', 9);
  await db.execute("INSERT INTO rooms (id, name, joined_at, last_read) VALUES ('cn', 'No date', NULL, 0)");
  await saveIncomingDirect(db, direct('d1', 'off1ann', 'Hi', 1));
  expect((await inbox(db, ME)).map(r => r.id)).toEqual(['off1ann', 'c9', 'c5', 'cn']);
});

test('unread conversations come first, circles and people alike', async () => {
  const db = await migratedMemoryDb();
  await saveIncomingDirect(db, direct('d1', 'off1ann', 'Older, unread', 10));
  await saveIncomingDirect(db, direct('d2', 'off1bob', 'Older still, unread', 5));
  await saveIncomingDirect(db, direct('d3', 'off1cat', 'Newest, read', 50));
  await markDirectRead(db, 'off1cat');
  expect((await inbox(db, ME)).map(r => r.id)).toEqual([
    'off1ann',
    'off1bob',
    'off1cat',
  ]);
  // Once read, a conversation drops back into date order.
  await markDirectRead(db, 'off1bob');
  expect((await inbox(db, ME)).map(r => r.id)).toEqual([
    'off1ann',
    'off1cat',
    'off1bob',
  ]);
});
