// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Shared quotes and thoughts kept in documents a new member can always be sent (step 12b), between
 * fake phones. The fake, like the SDK, never sends a whole document over 32 KiB.
 */
import type { Contribution } from '../../src/domain/contributions';
import { contributionValue } from '../../src/domain/contributions';
import { DOC_NEAR_BYTES, DOC_WHOLE_BYTES } from '../../src/domain/docSizes';
import type { DataValue } from '../../src/domain/types';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useCircle } from '../../src/stores/circle';
import { updateOwnCircleLog } from '../../src/stores/circleLog';
import { configureServices } from '../../src/stores/services';
import {
  sharedInCircle,
  tidyShared,
  writeShared,
} from '../../src/stores/sharedItems';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let network: FakeMeshNetwork;
let me: FakeMeshService;
let circle: string;
const ME = 'off1me';

const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise<void>(r => setImmediate(r));
};
const quote = (i: number): { key: string; item: Contribution } => ({
  key: `quote.${String(i).padStart(3, '0')}`,
  item: {
    book: 'main',
    kind: 'quote',
    text: `${i} ${'a line worth keeping '.repeat(20)}`.trim(),
    page: i,
    at: i,
  },
});
const quotes = (n: number) => Array.from({ length: n }, (_, i) => quote(i));
const join = async (address: string) => {
  const phone = network.createDevice(address);
  await phone.start();
  await phone.startSync();
  await me.invite(circle, address);
  await settle();
  return phone;
};
const seenBy = async (phone: FakeMeshService) => {
  configureServices({ mesh: phone, db: migratedMemoryDb() });
  const found = await sharedInCircle(circle, [ME]);
  configureServices({ mesh: me, db: migratedMemoryDb() });
  return found;
};
const text = (value: string): DataValue => ({ kind: 'text', value });
/** As 1.2.0 wrote them: everything in the member document. */
const heavyMember = async (n: number) => {
  await me.mapSet(circle, `p.${ME}`, 'profile', 'name', text('Ada'));
  for (const { key, item } of quotes(n))
    await me.mapSet(circle, `p.${ME}`, 'shared', key, contributionValue(item));
  me.flush(circle, `p.${ME}`);
};

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  network = new FakeMeshNetwork();
  me = network.createDevice(ME);
  await me.start();
  await me.startSync();
  circle = await me.createCircle('Heavy');
  configureServices({ mesh: me, db: migratedMemoryDb() });
});
afterEach(() => jest.restoreAllMocks());

test('the trouble this mends: a member document too big never reaches someone who joins', async () => {
  await heavyMember(100);
  expect(await me.docSize(circle, `p.${ME}`)).toBeGreaterThan(DOC_WHOLE_BYTES);
  const late = await join('off1late');
  expect(await late.docJson(circle, `p.${ME}`)).toEqual({});
});

test('someone who joins late gets everything a heavy sharer gave', async () => {
  await writeShared(circle, quotes(150));
  const docs = await me.listDocs(circle);
  expect(docs).toEqual(expect.arrayContaining([`p.${ME}`, `s.${ME}.1`]));
  for (const doc of docs)
    expect(await me.docSize(circle, doc)).toBeLessThanOrEqual(DOC_WHOLE_BYTES);
  const late = await join('off1late');
  const found = await seenBy(late);
  expect(found.map(c => c.key).sort()).toEqual(quotes(150).map(q => q.key));
  expect(new Set(found.map(c => c.by))).toEqual(new Set([ME]));
});

test('a few quotes stay in the member document, where older phones look', async () => {
  await writeShared(circle, quotes(5));
  expect(await me.listDocs(circle)).not.toContain(`s.${ME}.1`);
});

test('a cover id always stays in the member document', async () => {
  await heavyMember(100);
  await writeShared(circle, [
    { key: 'cover', item: { book: 'main', kind: 'cover', coverId: 7, at: 999 } },
  ]);
  expect(await me.mapGet(circle, `p.${ME}`, 'shared', 'cover')).not.toBeNull();
});

test('a document already too big is tidied, oldest first, and loses nothing', async () => {
  await heavyMember(100);
  await tidyShared(circle);
  expect(await me.docSize(circle, `p.${ME}`)).toBeLessThanOrEqual(
    DOC_NEAR_BYTES,
  );
  expect(await me.mapGet(circle, `p.${ME}`, 'shared', 'quote.000')).toBeNull();
  expect(
    await me.mapGet(circle, `p.${ME}`, 'shared', 'quote.099'),
  ).not.toBeNull();
  const late = await join('off1late');
  expect(await seenBy(late)).toHaveLength(100);
  expect(await late.mapGet(circle, `p.${ME}`, 'profile', 'name')).toEqual(
    text('Ada'),
  );
});

test('nothing leaves the old document before its copy is saved', async () => {
  await heavyMember(100);
  jest.spyOn(me, 'save').mockRejectedValueOnce(new Error('closed'));
  await expect(tidyShared(circle)).rejects.toThrow('closed');
  for (const { key } of quotes(100))
    expect(await me.mapGet(circle, `p.${ME}`, 'shared', key)).not.toBeNull();
  // The next time goes on from there, and each still counts once.
  await tidyShared(circle);
  expect(await seenBy(me)).toHaveLength(100);
  expect(await me.docSize(circle, `p.${ME}`)).toBeLessThanOrEqual(
    DOC_NEAR_BYTES,
  );
});

test('sharing something again writes it where it already is', async () => {
  await writeShared(circle, quotes(150));
  const moved = (await me.docJson(circle, `s.${ME}.1`)) as {
    shared: Record<string, unknown>;
  };
  const key = Object.keys(moved.shared)[0]!;
  await writeShared(circle, [quote(Number(key.slice(6)))]);
  expect(await me.mapGet(circle, `p.${ME}`, 'shared', key)).toBeNull();
  expect((await seenBy(me)).filter(c => c.key === key)).toHaveLength(1);
});

test('two shares at once both arrive', async () => {
  await Promise.all([
    writeShared(circle, quotes(80)),
    writeShared(
      circle,
      quotes(160).slice(80),
    ),
  ]);
  expect(await seenBy(me)).toHaveLength(160);
});

const tidied = async () =>
  (await me.docSize(circle, `p.${ME}`)) <= DOC_NEAR_BYTES;

test('logging a session tidies a full document', async () => {
  await heavyMember(100);
  await updateOwnCircleLog(circle, 'main', log => ({ ...log, page: 40 }));
  await settle();
  expect(await tidied()).toBe(true);
  expect(await me.mapGet(circle, `p.${ME}`, 'now', 'page')).toEqual({
    kind: 'int',
    value: 40,
  });
});

test('opening a circle tidies one that was full before', async () => {
  await heavyMember(100);
  await useCircle.getState().load(circle);
  await settle();
  expect(await tidied()).toBe(true);
  expect(useCircle.getState().shared).toHaveLength(100);
});
