// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { pickImportFiles } from '../../src/data/pickCsv';
import type { LibraryBook } from '../../src/domain/library';
import {
  EXPORT_PAGES,
  IMPORT_GUIDE,
  ImportScreen,
} from '../../src/features/log/ImportScreen';
import { RESTORE_ERRORS } from '../../src/features/log/RestorePreview';
import { detailsConsent } from '../../src/features/lookupConsent';
import type { RestorePlan } from '../../src/domain/exportData';
import { useAppearance } from '../../src/stores/appearance';
import { planRestoreFrom, restore } from '../../src/stores/exportData';
import { useLibrary } from '../../src/stores/library';

jest.mock('../../src/data/pickCsv', () => ({ pickImportFiles: jest.fn() }));
jest.mock('../../src/stores/exportData', () => ({
  planRestoreFrom: jest.fn(),
  restore: jest.fn(async () => {}),
}));

const CSV = [
  'Title,Authors,ISBN/UID,Read Status,Date Added,Last Date Read,Dates Read,Star Rating,Review',
  'Piranesi,Susanna Clarke,9781635575637,read,2025/01/01,2025/03/10,2025/03/10,4.5,',
  'Dune,Frank Herbert,9780441172719,to-read,2025/01/01,,,,',
  'Middlemarch,George Eliot,,did-not-finish,2025/01/01,,,,',
].join('\n');

const dune = {
  id: 'd',
  title: 'Dune',
  author: 'Frank Herbert',
  isbn: null,
  importKey: '9780441172719',
} as LibraryBook;

let importBooks: jest.Mock;
let fillDetails: jest.Mock;
let alert: jest.SpyInstance;
const picked = pickImportFiles as jest.Mock;
/** The picker's answer for one text file. */
const file = (text: string, name = 'export.csv') => [{ name, text }];

beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  importBooks = jest.fn(async (books: unknown[]) => ({
    added: books.length,
    already: 0,
    filled: 0,
  }));
  fillDetails = jest.fn(async () => ({ filled: 1, failed: 0, left: 0 }));
  useAppearance.setState({ internet: 'ask' });
  useLibrary.setState({
    books: [dune],
    covers: {},
    importBooks,
    fillDetails,
    missingDetails: () => [dune],
  });
  setBookLookup({ online: async () => true } as unknown as BookLookup);
});

async function press(text: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
}

test('links to each site’s export page', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<ImportScreen />);
  await press('StoryGraph export page');
  expect(open).toHaveBeenCalledWith(EXPORT_PAGES.storygraph.url);
});

test('says, for each site, which file to download and what comes across', async () => {
  await render(<ImportScreen />);
  expect(screen.getByText('Goodreads')).toBeTruthy();
  expect(screen.getByText('StoryGraph')).toBeTruthy();
  expect(screen.getByText(IMPORT_GUIDE.goodreads)).toBeTruthy();
  expect(screen.getByText(IMPORT_GUIDE.storygraph)).toBeTruthy();
  expect(screen.getByText(IMPORT_GUIDE.other)).toBeTruthy();
  expect(IMPORT_GUIDE.goodreads).toMatch(/Export Library/);
  expect(IMPORT_GUIDE.goodreads).toMatch(/no authors or ISBNs/);
  expect(IMPORT_GUIDE.storygraph).toMatch(/Generate export/);
  expect(IMPORT_GUIDE.storygraph).toMatch(/no page counts/);
});

test('previews by pile, leaves what is already here, then imports the rest', async () => {
  importBooks.mockResolvedValueOnce({ added: 2, already: 1, filled: 0 });
  picked.mockResolvedValue(file(CSV));
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText('From StoryGraph')).toBeTruthy();
  expect(
    screen.getByText('1 book is already in your library and stays as it is.'),
  ).toBeTruthy();
  await press('Import 2 books');
  // The whole file goes to the store, which plans it again against the library as it is then.
  expect(importBooks.mock.calls[0][0].map((b: LibraryBook) => b.title)).toEqual(
    ['Piranesi', 'Dune', 'Middlemarch'],
  );
  expect(screen.getByText('Added 2 books')).toBeTruthy();
});

test('books already here that the file knows more about are filled in, and the preview says what', async () => {
  const bare = {
    id: 'p',
    title: 'Piranesi',
    author: '',
    isbn: null,
    importKey: 'title:piranesi|',
    totalPages: 0,
    status: 'finished',
    pageFloor: 0,
    stoppedPage: null,
    rating: null,
    review: null,
    startedAt: null,
    finishedAt: null,
  } as LibraryBook;
  useLibrary.setState({ books: [dune, bare], reads: [], sessions: [] });
  importBooks.mockResolvedValueOnce({ added: 1, already: 2, filled: 1 });
  picked.mockResolvedValue(file(CSV));
  await render(<ImportScreen />);
  await press('Choose files');
  expect(
    screen.getByText(
      "2 books are already in your library. 1 gets what it's missing: author, ISBN, rating and reading dates. Nothing you have is changed.",
    ),
  ).toBeTruthy();
  await press('Import 1 book');
  // The store gets the whole file and plans it again against the library as it is then.
  expect(importBooks.mock.calls[0][0]).toHaveLength(3);
  expect(screen.getByText('Added 1 book')).toBeTruthy();
  expect(
    screen.getByText('1 book already here got what it was missing.'),
  ).toBeTruthy();
});

test('a file with nothing new but more to say about books here offers Fill in', async () => {
  const bare = {
    id: 'd',
    title: 'Dune',
    author: '',
    isbn: null,
    importKey: 'title:dune|',
    totalPages: 0,
    status: 'want',
    pageFloor: 0,
    stoppedPage: null,
    rating: null,
    review: null,
    startedAt: null,
    finishedAt: null,
  } as LibraryBook;
  useLibrary.setState({ books: [bare], reads: [], sessions: [] });
  importBooks.mockResolvedValueOnce({ added: 0, already: 1, filled: 1 });
  picked.mockResolvedValue(
    file(
      'Title,Authors,ISBN/UID,Read Status,Date Added,Last Date Read,Dates Read,Star Rating,Review\nDune,Frank Herbert,9780441172719,to-read,2025/01/01,,,,',
    ),
  );
  await render(<ImportScreen />);
  await press('Choose files');
  await press('Fill in 1 book');
  expect(importBooks).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Filled in 1 book')).toBeTruthy();
});

test('a file with no books, or one Stoddle can’t read, says so; a cancelled pick changes nothing', async () => {
  picked.mockResolvedValueOnce(file('Name,Email\nA,b'));
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText('No books found in that file.')).toBeTruthy();
  picked.mockResolvedValueOnce([{ name: 'a.pdf', unreadable: true }]);
  await press('Choose files');
  expect(screen.getByText(/can't read this kind of file/)).toBeTruthy();
  picked.mockResolvedValueOnce(null);
  await press('Choose files');
  expect(importBooks).not.toHaveBeenCalled();
});

test('Get covers and page counts asks first, then looks the books up', async () => {
  picked.mockResolvedValue(file(CSV));
  await render(<ImportScreen />);
  await press('Choose files');
  await press('Import 2 books');
  await press('Get covers and page counts');
  expect(alert.mock.calls[0][1]).toBe(detailsConsent(1).message);
  expect(fillDetails).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2] as {
    text: string;
    onPress?: () => void;
  }[];
  await act(async () =>
    buttons.find(b => b.text === 'Allow Once')?.onPress?.(),
  );
  expect(fillDetails).toHaveBeenCalled();
  expect(screen.getByText('Filled in 1 book.')).toBeTruthy();
});

test('Get covers and page counts says how many are left when Open Library is busy', async () => {
  fillDetails.mockResolvedValue({
    filled: 120,
    failed: 0,
    left: 180,
    stoppedBy: 'busy',
  });
  useAppearance.setState({ internet: 'always' });
  picked.mockResolvedValue(file(CSV));
  await render(<ImportScreen />);
  await press('Choose files');
  await press('Import 2 books');
  await press('Get covers and page counts');
  expect(
    screen.getByText(
      'Filled in 120 books, 180 left. Open Library is busy. Try again in a few minutes.',
    ),
  ).toBeTruthy();
  // The row stays, so a later tap goes on with the rest.
  expect(screen.getByText('Get covers and page counts')).toBeTruthy();
});

const restorePlan = (counts: Partial<RestorePlan['counts']>, books = 1) =>
  ({
    newBooks: Array.from({ length: books }, (_, i) => ({ id: `n${i}` })),
    filledBooks: [],
    reads: [],
    sessions: [{ id: 's' }],
    words: [],
    quotes: [],
    covers: {},
    details: {},
    editions: {},
    unlocks: [],
    newLists: [],
    listPlaces: [],
    bloom: [],
    readingGoal: null,
    profiles: [],
    mainId: null,
    patchedProfiles: [],
    mainChoices: [],
    counts: {
      newBooks: books,
      alreadyHere: 0,
      sessions: 1,
      reads: 0,
      words: 0,
      quotes: 0,
      lists: 0,
      profiles: 0,
      profilesSkipped: 0,
      ...counts,
    },
  } as unknown as RestorePlan);

test('a Stoddle export shows what it adds, then restores', async () => {
  picked.mockResolvedValue(file('{"format":"stoddle-export"}', 'a.json'));
  (planRestoreFrom as jest.Mock).mockResolvedValue({
    ok: true,
    plan: restorePlan({ alreadyHere: 2, words: 4, profilesSkipped: 1 }, 3),
  });
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText('From a Stoddle export')).toBeTruthy();
  expect(screen.getByText('New books')).toBeTruthy();
  expect(screen.getByText('Books already here')).toBeTruthy();
  expect(screen.queryByText('Earlier reads')).toBeNull();
  expect(
    screen.getByText(/1 profile stays out: five is the most\./),
  ).toBeTruthy();
  await press('Restore');
  expect(restore).toHaveBeenCalled();
  expect(importBooks).not.toHaveBeenCalled();
  expect(screen.getByText('Added 3 books')).toBeTruthy();
  expect(
    screen.getByText(
      '2 books were already here and got what they were missing.',
    ),
  ).toBeTruthy();
});

test('a damaged or newer Stoddle export is refused', async () => {
  picked.mockResolvedValue(
    file('{"format":"stoddle-export","version":99', 'a.json'),
  );
  (planRestoreFrom as jest.Mock).mockResolvedValue({
    ok: false,
    error: 'NEWER_VERSION',
  });
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText(RESTORE_ERRORS.NEWER_VERSION)).toBeTruthy();
  expect(restore).not.toHaveBeenCalled();
});

test('with a profile to restore, asks which is main and plans again on a change', async () => {
  const text = '{"format":"stoddle-export"}';
  picked.mockResolvedValue(file(text, 'a.json'));
  const planned = (mainId: string) => ({
    ok: true as const,
    plan: {
      ...restorePlan({ profiles: 1 }),
      mainId,
      mainChoices: [
        { id: 'new', label: 'Personal', name: 'Ana', restored: false },
        { id: 'old', label: 'Ana', name: 'Ana', restored: true },
      ],
    },
  });
  jest
    .mocked(planRestoreFrom)
    .mockImplementation(async (_text, mainId) => planned(mainId ?? 'old'));
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText('Main profile')).toBeTruthy();
  expect(screen.getByLabelText('Personal · Ana, On this phone')).toBeTruthy();
  expect(screen.getByLabelText('Ana, From the file, selected')).toBeTruthy();
  expect(screen.getByText(/it can't be deleted/)).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Personal · Ana, On this phone'));
  });
  expect(planRestoreFrom).toHaveBeenLastCalledWith(text, 'new');
  await press('Restore');
  expect(jest.mocked(restore).mock.calls.at(-1)![0].mainId).toBe('new');
});

test('any file: a list of titles and ISBNs, previewed with what it held', async () => {
  picked.mockResolvedValue(
    file(
      'My books\n- Piranesi by Susanna Clarke\n- 978-0-441-17271-9\n',
      'books.txt',
    ),
  );
  useLibrary.setState({ books: [] });
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText('From your file')).toBeTruthy();
  expect(
    screen.getByText(
      /^Found titles, authors and ISBNs\. No dates or ratings\. 1 book has only an ISBN/,
    ),
  ).toBeTruthy();
  await press('Import 2 books');
  expect(importBooks.mock.calls[0][0].map((b: LibraryBook) => b.title)).toEqual(
    ['Piranesi', 'ISBN 9780441172719'],
  );
});

test('several files are merged; a Stoddle export must come on its own', async () => {
  useLibrary.setState({ books: [] });
  picked.mockResolvedValueOnce([
    { name: 'a.json', text: '[{"title":"Piranesi","isbn":"9781635575637"}]' },
    {
      name: 'b.csv',
      text: 'Book Title;ISBN\nPiranesi;9781635575637\nKindred;',
    },
  ]);
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText('From your files')).toBeTruthy();
  expect(screen.getByText('Import 2 books')).toBeTruthy();
  await press('Import 2 books');
  picked.mockResolvedValueOnce([
    { name: 'a.json', text: '{"format":"stoddle-export"}' },
    { name: 'b.csv', text: CSV },
  ]);
  await render(<ImportScreen />);
  await press('Choose files');
  expect(screen.getByText('Choose a Stoddle export on its own.')).toBeTruthy();
});

test('books with only an ISBN: the button also gets their titles', async () => {
  const untitled = {
    id: 'u',
    title: 'ISBN 9780441172719',
    author: '',
    importKey: '9780441172719',
  } as LibraryBook;
  useLibrary.setState({ missingDetails: () => [untitled] });
  picked.mockResolvedValue(file(CSV));
  await render(<ImportScreen />);
  await press('Choose files');
  await press('Import 2 books');
  expect(screen.getByText('Get titles, covers and page counts')).toBeTruthy();
  expect(
    screen.getByText(
      '1 book has an ISBN but no title, cover or page count yet.',
    ),
  ).toBeTruthy();
});
