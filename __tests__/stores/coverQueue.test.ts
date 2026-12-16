// SPDX-License-Identifier: AGPL-3.0-or-later
/** The one cover run (user's decisions 2026-12-16): Shelf's order, covers at once, off screen. */
import { AppState } from 'react-native';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { kvGet } from '../../src/data/kv';
import { insertBook, putCover } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import type { BookStatus, LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { FakeNotifier } from '../../src/notify/FakeNotifier';
import { useAppearance } from '../../src/stores/appearance';
import {
  clearCoverTries,
  KV_COVER_MISSES,
  stopCoverRetries,
  sweepCovers,
  useLibrary,
} from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { useUnlocks } from '../../src/stores/unlocks';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const book = (
  id: string,
  status: BookStatus,
  addedAt: number,
): LibraryBook => ({
  id,
  isbn: null,
  title: id,
  author: 'Someone',
  totalPages: 100,
  binding: null,
  status,
  addedAt,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
});

let db: Db;
let notifier: FakeNotifier;
let asked: string[];
const library = () => useLibrary.getState();
const appState = AppState as unknown as {
  currentState: unknown;
  addEventListener: jest.Mock;
};
/** Kept across tests: the run counts the app's trips off screen with one listener for good. */
let appListeners: ((state: string) => void)[] = [];

function lookup(answer: (title: string) => Promise<string | null>) {
  asked = [];
  setBookLookup({
    online: async () => true,
    coverFor: async (b: { title: string }) => {
      asked.push(b.title);
      return answer(b.title);
    },
  } as unknown as BookLookup);
}

const cover = (title: string) => `data:image/jpeg;base64,${title}`;

beforeEach(async () => {
  clearCoverTries();
  appState.currentState = 'active';
  appState.addEventListener.mockImplementation(
    (_: string, fn: (state: string) => void) => {
      appListeners.push(fn);
      return {
        remove: () => {
          appListeners = appListeners.filter(l => l !== fn);
        },
      };
    },
  );
  db = await migratedMemoryDb();
  await insertBook(db, book('Wanted', 'want', 3));
  await insertBook(db, book('Finished', 'finished', 2));
  await insertBook(db, book('Reading', 'reading', 1));
  notifier = new FakeNotifier();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
    notifier,
  });
  useAppearance.setState({ internet: 'always' });
  await library().refresh();
  lookup(async title => cover(title));
});

afterEach(() => {
  stopCoverRetries();
  appState.currentState = undefined;
});

const goTo = (state: string) => {
  appState.currentState = state;
  for (const fn of [...appListeners]) fn(state);
};

test("Shelf's books come first: Reading now, then the piles below it in Shelf's order", async () => {
  await library().fetchMissingCovers();
  expect(asked).toEqual(['Reading', 'Wanted', 'Finished']);
});

test('each cover shows as soon as it comes, not when the run ends', async () => {
  const seen: string[][] = [];
  lookup(async title => {
    seen.push(Object.keys(library().covers).sort());
    return cover(title);
  });
  await library().fetchMissingCovers();
  expect(seen).toEqual([[], ['Reading'], ['Reading', 'Wanted']]);
});

test('a book moved onto Reading now mid-run is next', async () => {
  lookup(async title => {
    if (title === 'Reading') await library().move('Finished', 'reading');
    return cover(title);
  });
  await library().fetchMissingCovers();
  expect(asked).toEqual(['Reading', 'Finished', 'Wanted']);
});

test('sweeps asked for together share one run: nothing is fetched twice', async () => {
  await Promise.all([sweepCovers(), sweepCovers(), sweepCovers()]);
  expect([...asked].sort()).toEqual(['Finished', 'Reading', 'Wanted']);
});

test('a book that found nothing is kept across launches, and a new title looks again at once', async () => {
  lookup(async () => null);
  await library().fetchMissingCovers();
  const saved = JSON.parse((await kvGet(db, KV_COVER_MISSES)) ?? '{}');
  expect(Object.keys(saved).sort()).toEqual(['Finished', 'Reading', 'Wanted']);
  expect(library().coverOutcomes.Reading).toBe('notFound');
  expect(library().booksWithoutCover()).toEqual([]);
  await library().editBook(
    'Reading',
    { title: 'Reading again', author: 'Someone', totalPages: 100, binding: null },
    undefined,
  );
  expect(library().booksWithoutCover().map(b => b.id)).toEqual(['Reading']);
});

test('iOS: a lookup cut off by the app leaving the screen is not marked, and goes on when it comes back', async () => {
  let first = true;
  lookup(async title => {
    if (title === 'Reading' && first) {
      first = false;
      goTo('background');
      throw new TypeError('Network request failed');
    }
    return cover(title);
  });
  const run = library().fetchMissingCovers();
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  expect(asked).toEqual(['Reading']);
  expect(library().coverOutcomes.Reading).toBeUndefined();
  goTo('active');
  await run;
  expect(asked).toEqual(['Reading', 'Reading', 'Wanted', 'Finished']);
  expect(Object.keys(library().covers).sort()).toEqual([
    'Finished',
    'Reading',
    'Wanted',
  ]);
});

describe("Android's progress notification", () => {
  beforeEach(() => {
    notifier.holdsInBackground = true;
  });

  test('shows for 3 or more books, counts up, and comes down at the end', async () => {
    await library().fetchMissingCovers();
    expect(notifier.progressShown).toEqual([
      { title: 'Getting covers', body: '1 of 3', done: 0, total: 3 },
      { title: 'Getting covers', body: '2 of 3', done: 1, total: 3 },
      { title: 'Getting covers', body: '3 of 3', done: 2, total: 3 },
      null,
    ]);
  });

  test('keeps the run going off screen', async () => {
    lookup(async title => {
      if (title === 'Reading') goTo('background');
      return cover(title);
    });
    await library().fetchMissingCovers();
    expect(asked).toEqual(['Reading', 'Wanted', 'Finished']);
    expect(notifier.progressOn).toBeNull();
  });

  test('comes down when the run ends early, too', async () => {
    lookup(async () => {
      throw Object.assign(new Error('busy'), { kind: 'busy' });
    });
    await library().fetchMissingCovers();
    expect(notifier.progressOn).toBeNull();
  });

  test('is not shown for one or two books', async () => {
    await library().fetchMissingCovers();
    notifier.progressShown = [];
    await insertBook(db, book('New', 'want', 9));
    await library().refresh();
    await library().fetchMissingCovers();
    expect(notifier.progressShown).toEqual([]);
  });

  test('never starts while the app is off screen', async () => {
    appState.currentState = 'background';
    const run = library().fetchMissingCovers();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    expect(notifier.progressShown).toEqual([]);
    goTo('active');
    await run;
  });
});

describe('after a new ISBN (2026-12-16)', () => {
  const OLD = 'data:image/jpeg;base64,OLD';

  beforeEach(async () => {
    await putCover(db, 'Reading', OLD);
    await library().refresh();
    setBookLookup({
      online: async () => true,
      coverFor: async (b: { isbn: string | null }) =>
        b.isbn ? cover(b.isbn) : null,
      details: async () => null,
      editions: async () => [],
    } as unknown as BookLookup);
  });

  test("Change and Find Cover wears the new ISBN's cover and keeps the old in Your covers", async () => {
    const keepWorn = jest.fn(async () => {});
    useUnlocks.setState({ keepWorn });
    await library().editBook(
      'Reading',
      {
        title: 'Reading',
        author: 'Someone',
        totalPages: 100,
        binding: null,
        isbn: '9780441013593',
      },
      undefined,
    );
    await library().isbnChanged('Reading', true);
    expect(library().covers.Reading).toBe(cover('9780441013593'));
    expect(keepWorn).toHaveBeenCalledWith('Reading', OLD);
  });

  test('keeping the cover leaves it on', async () => {
    await library().isbnChanged('Reading', false);
    expect(library().covers.Reading).toBe(OLD);
  });

  test('sends nothing with Never', async () => {
    useAppearance.setState({ internet: 'never' });
    await library().isbnChanged('Reading', true);
    expect(library().covers.Reading).toBe(OLD);
  });
});
