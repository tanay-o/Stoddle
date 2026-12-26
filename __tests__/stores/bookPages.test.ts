// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your own copy's pages (1.2, F24), in the real database. */
import { pagesOfBook } from '../../src/data/bookPages';
import type { Db } from '../../src/data/schema';
import { dragIsNews, useBookPages } from '../../src/stores/bookPages';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
const pages = () => useBookPages.getState();
const shown = () => pages().pages.b1 ?? [];

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({ db: Promise.resolve(db) } as any);
  useBookPages.setState({ pages: {}, stuck: {} });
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

test('what sticks out of an owned book is read without its photos, and kept up to date', async () => {
  const cover = 'data:image/jpeg;base64,FRONT';
  for (const id of ['b1', 'b2'])
    await db.execute(
      `INSERT INTO books (id, title, author, total_pages, binding, status, added_at, page_floor, owned)
       VALUES (?, 'Dune', '', 400, 'moss', 'reading', 1, 0, ?)`,
      [id, id === 'b1' ? 1 : 0],
    );
  await db.execute(
    'INSERT INTO book_copies (book_id, front, updated_at) VALUES (?, ?, 1)',
    ['b1', cover],
  );
  await db.execute('INSERT INTO book_covers (book_id, image) VALUES (?, ?)', [
    'b1',
    cover,
  ]);
  const stuck = [
    {
      id: 't',
      item: { kind: 'tab' as const, colour: 'normal-Blue' as const },
      side: 'right' as const,
      at: 0.5,
    },
  ];
  const page = await pages().add('b1', { page: 3, kind: 'written', stuck });
  await pages().add('b1', { page: 9, kind: 'written' });
  await pages().add('b2', { page: 3, kind: 'written', stuck });
  expect(pages().stuck).toEqual({
    b1: { worn: true, pages: [{ id: page.id, page: 3, stuck }] },
  });
  await db.execute("UPDATE book_covers SET image = 'other'");
  await pages().loadStuck();
  expect(pages().stuck.b1!.worn).toBe(false);
  await pages().remove(page);
  expect(pages().stuck).toEqual({});
});

test('what is written on a note is saved with its page, and left out of the closed book', async () => {
  await db.execute(
    `INSERT INTO books (id, title, author, total_pages, status, owned, added_at)
     VALUES ('b9', 'Emma', 'Jane Austen', 300, 'reading', 1, 1)`,
  );
  await db.execute("INSERT INTO book_copies (book_id, updated_at) VALUES ('b9', 1)");
  const at = {
    id: 'n',
    item: {
      kind: 'note' as const,
      colour: 'normal-Yellow' as const,
      shape: 'square' as const,
    },
    x: 80,
    y: 80,
  };
  await pages().add('b9', {
    page: 3,
    kind: 'written',
    stuck: [{ ...at, text: 'Mud!' }],
  });
  expect((await pagesOfBook(db, 'b9'))[0]!.stuck).toEqual([
    { ...at, text: 'Mud!' },
  ]);
  expect(pages().stuck.b9!.pages[0]!.stuck).toEqual([at]);
});

test('that a thing can be moved is news only once', async () => {
  expect(await dragIsNews()).toBe(true);
  expect(await dragIsNews()).toBe(false);
});
