// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { putSession } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { STODDLE_PICKS } from '../../src/domain/picks';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let asked: number[];

function lookupCovers(found = true) {
  asked = [];
  setBookLookup({
    cover: async (coverId: number) => {
      asked.push(coverId);
      return found ? `data:image/jpeg;base64,${coverId}` : null;
    },
  } as unknown as BookLookup);
}

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  await useLibrary.getState().refresh();
  lookupCovers();
});

const library = () => useLibrary.getState();

test('adding the picks puts all 17 on their shelves, marked, with no sessions', async () => {
  const result = await library().addPicks();
  expect(result).toEqual({ added: 17, already: 0, missingCovers: 17 });
  expect(library().books.every(b => b.pick)).toBe(true);
  expect(library().sessions).toEqual([]);
  expect(asked).toEqual([]);
  // Adding them again adds nothing.
  expect(await library().addPicks()).toMatchObject({ added: 0, already: 17 });
});

test('covers come by cover id, once each, and stay for the next time', async () => {
  await library().addPicks();
  expect(await library().fetchPickCovers()).toEqual({ fetched: 17, failed: 0 });
  expect([...asked].sort()).toEqual(STODDLE_PICKS.map(p => p.coverId).sort());
  const dune = library().books.find(b => b.title === 'Dune')!;
  expect(library().covers[dune.id]).toBe(`data:image/jpeg;base64,${11481354}`);

  // Removed and added again: the covers are back without a download.
  await library().removePicks();
  asked = [];
  const again = await library().addPicks();
  expect(again.missingCovers).toBe(0);
  expect(await library().fetchPickCovers()).toEqual({ fetched: 0, failed: 0 });
  expect(asked).toEqual([]);
});

test('a cover that cannot be had is counted as failed and tried again later', async () => {
  lookupCovers(false);
  await library().addPicks();
  expect(await library().fetchPickCovers()).toEqual({ fetched: 0, failed: 17 });
  lookupCovers(true);
  expect((await library().fetchPickCovers()).fetched).toBe(17);
});

test('Remove leaves a pick the reader has read or moved', async () => {
  await library().addPicks();
  const [dune, hobbit] = ['Dune', 'The Hobbit'].map(
    title => library().books.find(b => b.title === title)!,
  );
  await putSession(db, dune!.id, {
    id: 's1',
    startPage: 288,
    endPage: 300,
    minutes: 20,
    endedAt: Date.now(),
    source: 'manual',
  });
  await library().move(hobbit!.id, 'reading');
  expect(await library().removePicks()).toBe(15);
  expect(
    library()
      .books.map(b => b.title)
      .sort(),
  ).toEqual(['Dune', 'The Hobbit']);
  expect(library().books.some(b => b.pick)).toBe(false);
});
