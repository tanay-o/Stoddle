// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { insertBook } from '../../src/data/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import {
  resetSharpFronts,
  sharpOf,
  useSharpFronts,
} from '../../src/stores/sharpFronts';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const front = 'data:image/jpeg;base64,small';
const large = 'data:image/jpeg;base64,muchlargerpicture';
const largeCover = jest.fn(async (_: unknown): Promise<string | null> => large);
const fetch = (same = true) =>
  useSharpFronts.getState().fetch('b1', front, () => same);

beforeEach(async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, {
    id: 'b1',
    isbn: '9780141439549',
    title: 'Middlemarch',
    author: 'George Eliot',
    totalPages: 880,
    binding: 'oxblood',
    status: 'want',
    addedAt: 1,
    finishedAt: null,
    pageFloor: 0,
    startedAt: null,
    rating: null,
    review: null,
    stoppedPage: null,
    dnfReason: null,
    importKey: null,
  });
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  resetSharpFronts();
  largeCover.mockClear();
  setBookLookup({
    online: async () => true,
    largeCover,
  } as unknown as BookLookup);
  useAppearance.setState({ internet: 'always' });
  await useLibrary.getState().refresh();
});

test('the large picture is fetched once, by the ISBN, and used for that front only', async () => {
  await fetch();
  await fetch();
  expect(largeCover).toHaveBeenCalledTimes(1);
  expect(largeCover).toHaveBeenCalledWith({ isbn: '9780141439549' });
  const kept = useSharpFronts.getState().fronts.b1;
  expect(sharpOf(kept, front)).toBe(large);
  expect(sharpOf(kept, 'data:image/jpeg;base64,other')).toBe(
    'data:image/jpeg;base64,other',
  );
});

test('another picture isn’t used, nor asked for again at the next launch', async () => {
  await fetch(false);
  expect(sharpOf(useSharpFronts.getState().fronts.b1, front)).toBe(front);
  resetSharpFronts();
  await fetch();
  expect(largeCover).toHaveBeenCalledTimes(1);
});

test('with Internet on Never nothing is asked', async () => {
  useAppearance.setState({ internet: 'never' });
  await fetch();
  expect(largeCover).not.toHaveBeenCalled();
});

test('a failure keeps nothing, so the next launch tries again', async () => {
  largeCover.mockRejectedValueOnce(new Error('slow'));
  await expect(fetch()).rejects.toThrow('slow');
  resetSharpFronts();
  await fetch();
  expect(sharpOf(useSharpFronts.getState().fronts.b1, front)).toBe(large);
});
