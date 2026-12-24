// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your own copy's pages (1.2, F24), in the real database. */
import { pagesOfBook } from '../../src/data/bookPages';
import type { Db } from '../../src/data/schema';
import { useBookPages } from '../../src/stores/bookPages';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
const pages = () => useBookPages.getState();
const shown = () => pages().pages.b1 ?? [];

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({ db: Promise.resolve(db) } as any);
  useBookPages.setState({ pages: {} });
});

test('an added page is saved, and pages stay in the order of the book', async () => {
  await pages().add('b1', { page: 40, kind: 'printed', text: 'Late' });
  const early = await pages().add('b1', { page: 3, kind: 'written' });
  await pages().add('b2', { page: 1, kind: 'written' });
  expect(shown().map(p => p.page)).toEqual([3, 40]);
  expect(shown()[0]).toEqual(early);
  expect(await pagesOfBook(db, 'b1')).toEqual(shown());
});

test('changes show at once, and the last of many quick ones is what is saved', async () => {
  const page = await pages().add('b1', { page: 3, kind: 'written' });
  const saves = ['F', 'Fe', 'Fear'].map(text => pages().change(page, { text }));
  expect(shown()[0]!.text).toBe('Fear');
  await Promise.all([
    ...saves,
    pages().change(page, { marks: [{ start: 0, end: 4, colour: 'pink' }] }),
  ]);
  const [saved] = await pagesOfBook(db, 'b1');
  expect(saved).toMatchObject({
    text: 'Fear',
    marks: [{ start: 0, end: 4, colour: 'pink' }],
  });
});

test('changing a photo page keeps its photo', async () => {
  const photo = 'data:image/jpeg;base64,PPPP';
  const page = await pages().add('b1', { page: 3, kind: 'photo', photo });
  await pages().change(page, {
    stuck: [
      {
        id: 't',
        item: { kind: 'tab', colour: 'normal-Blue' },
        side: 'top',
        at: 1,
      },
    ],
  });
  const [saved] = await pagesOfBook(db, 'b1');
  expect(saved!.photo).toBe(photo);
  expect(saved!.stuck).toHaveLength(1);
});

test('a removed page goes, and Undo puts it back with everything on it', async () => {
  const page = await pages().add('b1', {
    page: 3,
    kind: 'printed',
    text: 'I must not fear.',
    marks: [{ start: 2, end: 6, colour: 'blue' }],
  });
  await pages().remove(page);
  expect(shown()).toEqual([]);
  expect(await pagesOfBook(db, 'b1')).toEqual([]);
  await pages().putBack(page);
  expect(shown()).toEqual([page]);
});

test('a change to a page that was just removed doesn’t bring it back', async () => {
  const page = await pages().add('b1', { page: 3, kind: 'written' });
  await pages().remove(page);
  await pages().change(page, { text: 'late' });
  expect(await pagesOfBook(db, 'b1')).toEqual([]);
});
