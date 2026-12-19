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
