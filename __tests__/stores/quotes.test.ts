// SPDX-License-Identifier: AGPL-3.0-or-later
import { listQuotes } from '../../src/data/quotes';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useQuotes } from '../../src/stores/quotes';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
const quotes = () => useQuotes.getState();

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  } as Parameters<typeof configureServices>[0]);
  useQuotes.setState({ quotes: [], loaded: false });
});

test('a quote is added, changed and removed, and Undo puts it back', async () => {
  expect(
    await quotes().add('b1', { text: ' Fear. ', page: 8 }, 300),
  ).toBeNull();
  const [kept] = await listQuotes(db);
  expect(kept).toMatchObject({ bookId: 'b1', text: 'Fear.', page: 8 });

  expect(
    await quotes().edit(kept!.id, { text: 'Fear!', page: 9 }, 300),
  ).toBeNull();
  expect(await listQuotes(db)).toEqual([{ ...kept, text: 'Fear!', page: 9 }]);
  expect(quotes().quotes).toEqual([{ ...kept, text: 'Fear!', page: 9 }]);

  const changed = quotes().quotes[0]!;
  await quotes().remove(kept!.id);
  expect(await listQuotes(db)).toEqual([]);
  await quotes().restore(changed);
  expect(await listQuotes(db)).toEqual([changed]);
});

test('a bad page saves nothing and leaves the quote as it was', async () => {
  expect(await quotes().add('b1', { text: 'A', page: 301 }, 300)).toBe(
    'PAGE_OUT_OF_RANGE',
  );
  expect(await listQuotes(db)).toEqual([]);
  await quotes().add('b1', { text: 'A', page: 3 }, 300);
  const [kept] = await listQuotes(db);
  expect(await quotes().edit(kept!.id, { text: '', page: 3 }, 300)).toBe(
    'QUOTE_REQUIRED',
  );
  expect(await listQuotes(db)).toEqual([kept]);
});

test('a draft is in no list of quotes until it is finished', async () => {
  const id = await quotes().keepDraft('b1', null, {
    text: 'She is ',
    page: 301,
  });
  expect(
    await quotes().keepDraft('b1', id, {
      text: 'She is tolerable ',
      page: 301,
    }),
  ).toBe(id);
  await quotes().load();
  expect(quotes().quotes).toEqual([]);
  expect(quotes().drafts).toMatchObject([
    { id, text: 'She is tolerable ', draft: true },
  ]);

  expect(await quotes().finish(id!, 300)).toBe('PAGE_OUT_OF_RANGE');
  await quotes().keepDraft('b1', id, { text: 'She is tolerable ', page: 12 });
  expect(await quotes().finish(id!, 300)).toBeNull();
  await quotes().load();
  expect(quotes().drafts).toEqual([]);
  expect(quotes().quotes).toEqual([
    {
      id,
      bookId: 'b1',
      text: 'She is tolerable',
      page: 12,
      createdAt: expect.any(Number),
    },
  ]);
});

test('a draft left empty is not kept', async () => {
  expect(
    await quotes().keepDraft('b1', null, { text: ' ', page: 3 }),
  ).toBeNull();
  const id = await quotes().keepDraft('b1', null, { text: 'A', page: null });
  await quotes().keepDraft('b1', id, { text: '', page: null });
  expect(await listQuotes(db)).toEqual([]);
  expect(quotes().drafts).toEqual([]);
});
