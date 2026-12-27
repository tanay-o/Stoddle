// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { LibraryBook } from '../../src/domain/library';
import { EditBookScreen } from '../../src/features/log/EditBookScreen';
import { useBloom } from '../../src/stores/bloom';
import { useAppearance } from '../../src/stores/appearance';
import { useBookCopies } from '../../src/stores/bookCopies';
import { useLibrary } from '../../src/stores/library';
import { usePageScan } from '../../src/stores/pageScan';
import { useUnlocks } from '../../src/stores/unlocks';
import { photographCover } from '../../src/features/scan/openBookPhoto';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographCover: jest.fn(async () => 'data:image/jpeg;base64,/9j/PHOTO'),
}));

jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = jest.requireActual('react-native');
  return {
    KeyboardAwareScrollView: ScrollView,
    useKeyboardState: () => 0,
  };
});

const OLD = 'data:image/jpeg;base64,/9j/OLD';
const NEW = 'data:image/jpeg;base64,/9j/NEW';
const goBack = jest.fn();
const navigate = jest.fn();
let editBook: jest.Mock;
const setOwned = jest.fn(async () => {});
const setSide = jest.fn(async () => {});
const keepWorn = jest.fn(async () => {});
let lookup: { online: jest.Mock; search: jest.Mock; cover: jest.Mock };

const dune: LibraryBook = {
  id: 'b1',
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 604,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: 1,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
};

async function renderEdit(params: Record<string, unknown> = {}) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <EditBookScreen
        navigation={{ goBack, navigate } as any}
        route={{ params: { id: 'b1', ...params } } as any}
      />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  editBook = jest.fn(async () => ({ ok: true }));
  useAppearance.setState({ internet: 'always' });
  useLibrary.setState({
    books: [dune],
    covers: { b1: OLD },
    links: [],
    editBook,
    setOwned,
  });
  useUnlocks.setState({ keepWorn });
  useBookCopies.setState({ copies: {}, setSide });
  lookup = {
    online: jest.fn(async () => true),
    search: jest.fn(async () => [
      { title: 'Dune', author: 'Frank Herbert', totalPages: 896, coverId: 9 },
      {
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: null,
        coverId: null,
      },
    ]),
    cover: jest.fn(async () => NEW),
  };
  setBookLookup(lookup as unknown as BookLookup);
});

const save = () =>
  act(() => fireEvent.press(screen.getByRole('button', { name: 'Save' })));

/** A sheet's choice runs once the sheet has gone. */
const settle = () => act(() => new Promise<void>(d => setTimeout(d, 400)));

/** Opens Change Cover and picks one of its choices. */
async function changeCover(choice: string) {
  await act(() => fireEvent.press(screen.getByTestId('edit-cover')));
  await act(() => fireEvent.press(screen.getByText(choice)));
}

test('the page holds everything about the book', async () => {
  await renderEdit();
  expect(screen.getByLabelText('Title').props.value).toBe('Dune');
  expect(screen.getByLabelText('Author').props.value).toBe('Frank Herbert');
  expect(screen.getByLabelText('Pages').props.value).toBe('604');
  for (const row of [
    'Look up details again',
    'I own this copy',
    'Page',
    'Lists',
    'Remove from shelf',
  ])
    expect(screen.getAllByText(row).length).toBeGreaterThan(0);
  // Rated once it is finished.
  expect(screen.queryByText('Rating')).toBeNull();
  // The binding grid shows only when asked for.
  expect(screen.queryByRole('radio', { name: 'Moss' })).toBeNull();
  // No ISBN yet: an empty field to type one in (2026-12-16).
  expect(screen.getByLabelText('ISBN').props.value).toBe('');
});

test("a scanned book's ISBN shows, and can be changed (2026-12-16)", async () => {
  useLibrary.setState({ books: [{ ...dune, isbn: '9780441172719' }] });
  await renderEdit();
  expect(screen.getByLabelText('ISBN').props.value).toBe('9780441172719');
});

test('an imported book shows the ISBN its file gave', async () => {
  useLibrary.setState({ books: [{ ...dune, importKey: '9780441013593' }] });
  await renderEdit();
  expect(screen.getByLabelText('ISBN').props.value).toBe('9780441013593');
});

describe('changing the ISBN asks first (2026-12-16)', () => {
  const isbnChanged = jest.fn(async () => {});
  beforeEach(() => {
    useLibrary.setState({
      books: [{ ...dune, isbn: '9780441172719' }],
      isbnChanged,
    } as never);
  });

  test('with a cover: Change and Find Cover swaps it once the new one comes', async () => {
    await renderEdit();
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('ISBN'), '0441013597'),
    );
    await save();
    expect(editBook).not.toHaveBeenCalled();
    expect(screen.getByText('Change the ISBN?')).toBeTruthy();
    expect(
      screen.getByText(
        'Stoddle finds this book by its ISBN, so its cover and details may change. Your reading, dates and notes stay as they are.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Change, keep the cover')).toBeTruthy();
    await act(() =>
      fireEvent.press(screen.getByText('Change and find a cover')),
    );
    expect(editBook).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ isbn: '0441013597' }),
      undefined,
    );
    expect(isbnChanged).toHaveBeenCalledWith('b1', true, false);
    expect(goBack).toHaveBeenCalled();
  });

  test('Change, Keep Cover keeps the cover it wears', async () => {
    await renderEdit();
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('ISBN'), '0441013597'),
    );
    await save();
    await act(() =>
      fireEvent.press(screen.getByText('Change, keep the cover')),
    );
    expect(isbnChanged).toHaveBeenCalledWith('b1', false, false);
  });

  test('without a cover there is one choice', async () => {
    useLibrary.setState({ covers: {} });
    await renderEdit();
    await act(() => fireEvent.changeText(screen.getByLabelText('ISBN'), ''));
    await save();
    expect(screen.getByText('Remove the ISBN?')).toBeTruthy();
    expect(screen.queryByText('Change, keep the cover')).toBeNull();
    await act(() => fireEvent.press(screen.getByText('Remove ISBN')));
    expect(editBook).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ isbn: '' }),
      undefined,
    );
  });

  test('an ISBN another book has is allowed, and said', async () => {
    useLibrary.setState({
      books: [
        { ...dune, isbn: '9780441172719' },
        { ...dune, id: 'b2', isbn: '9780441013593' },
      ],
    });
    await renderEdit();
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('ISBN'), '978-0-441-01359-3'),
    );
    expect(
      screen.getByText('Another book on your shelf has this ISBN.'),
    ).toBeTruthy();
  });
});

test('Save is greyed out until something changes, then saves only what you edited', async () => {
  await renderEdit();
  const button = screen.getByRole('button', { name: 'Save' });
  expect(button.props.accessibilityState).toEqual(
    expect.objectContaining({ disabled: true }),
  );
  await save();
  expect(editBook).not.toHaveBeenCalled();
  await act(() => fireEvent.changeText(screen.getByLabelText('Pages'), '612'));
  expect(
    screen.getByRole('button', { name: 'Save' }).props.accessibilityState,
  ).toEqual(expect.objectContaining({ disabled: false }));
  await save();
  expect(editBook).toHaveBeenCalledWith(
    'b1',
    { title: 'Dune', author: 'Frank Herbert', totalPages: 612, binding: null },
    undefined,
  );
  expect(keepWorn).not.toHaveBeenCalled();
  expect(goBack).toHaveBeenCalled();
});

test('a refused edit says why and stays', async () => {
  editBook.mockResolvedValue({ ok: false, errors: ['PAGES_BELOW_REACHED'] });
  await renderEdit();
  await act(() => fireEvent.changeText(screen.getByLabelText('Pages'), '10'));
  await save();
  expect(
    screen.getByText(
      "Total pages can't be lower than the furthest page you've read.",
    ),
  ).toBeTruthy();
  expect(goBack).not.toHaveBeenCalled();
});

test('Back with no changes just goes back', async () => {
  await renderEdit();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(goBack).toHaveBeenCalled();
});

test('Back with changes asks first: Keep Editing stays, Discard Changes goes', async () => {
  await renderEdit();
  await act(() => fireEvent.changeText(screen.getByLabelText('Title'), 'Dun'));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(
    screen.getByText("The changes you made to this book won't be saved."),
  ).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Keep editing')));
  expect(goBack).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  await act(() => fireEvent.press(screen.getByText('Discard changes')));
  expect(goBack).toHaveBeenCalled();
  expect(editBook).not.toHaveBeenCalled();
});

test('the cover itself opens Change Cover', async () => {
  await renderEdit();
  await act(() => fireEvent.press(screen.getByTestId('edit-cover')));
  expect(screen.getByText('Take a photo')).toBeTruthy();
  expect(screen.getByText('Choose a photo')).toBeTruthy();
  expect(screen.getByText('Look online')).toBeTruthy();
  expect(screen.getByText('Choose a binding')).toBeTruthy();
  expect(screen.getByText('Remove cover')).toBeTruthy();
});

describe('its other covers (1.2)', () => {
  const EDITION = 'data:image/jpeg;base64,/9j/EDITION';
  beforeEach(() => {
    useBloom.setState({ balance: 40 });
    useUnlocks.setState({
      unlocks: [
        { bookId: 'b1', coverId: 7, image: EDITION, unlockedAt: 5 },
      ] as never,
      editions: {
        b1: [
          { coverId: 7, year: 2015, publisher: 'Hodder', languages: ['eng'] },
          { coverId: 8, year: 2019, publisher: 'Ace', languages: ['eng'] },
        ],
      } as never,
      ahead: { ready: { b1: [8] }, downloaded: [], missing: [] } as never,
    });
  });
  afterEach(() => useUnlocks.setState({ unlocks: [], editions: {} } as never));

  test('a tap puts one on at once, in place of a photo waiting for Save', async () => {
    await renderEdit();
    expect(screen.getByText('On the book')).toBeTruthy();
    await changeCover('Take a photo');
    await settle();
    expect(screen.getByText('Save to keep it')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByTestId('edit-other-c:7')));
    expect(editBook).toHaveBeenCalledWith('b1', expect.anything(), EDITION);
    expect(screen.getByText('On the book')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('the plus opens one more; with too little Bloom it does nothing', async () => {
    await renderEdit();
    await act(() => fireEvent.press(screen.getByTestId('edit-plus')));
    expect(navigate).toHaveBeenCalledWith('CoverPull', { id: 'b1' });
    navigate.mockClear();
    await act(() => useBloom.setState({ balance: 5 }));
    await act(() => fireEvent.press(screen.getByTestId('edit-plus')));
    expect(navigate).not.toHaveBeenCalled();
  });

  test('a borrowed book keeps its lender’s cover and has no copy of yours', async () => {
    useLibrary.setState({ books: [{ ...dune, borrowed: true }] });
    await renderEdit();
    expect(
      screen.getByText('It keeps the cover of the copy you borrowed.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('edit-other-c:7')).toBeNull();
    expect(screen.queryByTestId('edit-plus')).toBeNull();
    expect(screen.queryByText('I own this copy')).toBeNull();
  });
});

test('a count that comes in while the page is open is followed, unless one was typed', async () => {
  useLibrary.setState({ books: [{ ...dune, totalPages: 0 }] });
  await renderEdit();
  await act(() => useLibrary.setState({ books: [dune] }));
  expect(screen.getByLabelText('Pages').props.value).toBe('604');
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await act(() => fireEvent.changeText(screen.getByLabelText('Pages'), '700'));
  await act(() =>
    useLibrary.setState({ books: [{ ...dune, totalPages: 610 }] }),
  );
  expect(screen.getByLabelText('Pages').props.value).toBe('700');
});

test('a finished book is rated here, and a removed one closes the page', async () => {
  useLibrary.setState({
    books: [{ ...dune, status: 'finished', rating: 4.5 }],
  });
  await renderEdit();
  expect(screen.getByText('4.5')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Remove from shelf')));
  expect(screen.getByText('Remove Dune?')).toBeTruthy();
  await act(() => useLibrary.setState({ books: [] }));
  expect(goBack).toHaveBeenCalledTimes(1);
});

test('opened from No Cover Found, Change Cover is already open', async () => {
  await renderEdit({ cover: true });
  expect(screen.getByText('Take a photo')).toBeTruthy();
});

test('a photo from the camera wears on save, keeps the old cover, and marks the copy owned', async () => {
  await renderEdit();
  await changeCover('Take a photo');
  expect(photographCover).toHaveBeenCalledWith('camera', expect.any(Number));
  await save();
  expect(keepWorn).toHaveBeenCalledWith('b1', OLD);
  expect(editBook).toHaveBeenLastCalledWith(
    'b1',
    expect.anything(),
    'data:image/jpeg;base64,/9j/PHOTO',
  );
  expect(setOwned).toHaveBeenCalledWith('b1', true);
  // It is your copy's front too (1.2).
  expect(setSide).toHaveBeenCalledWith(
    'b1',
    'front',
    'data:image/jpeg;base64,/9j/PHOTO',
  );
});

test('a photo from the library does not mark the copy owned', async () => {
  await renderEdit();
  await changeCover('Choose a photo');
  expect(photographCover).toHaveBeenCalledWith('library', expect.any(Number));
  await save();
  expect(setOwned).not.toHaveBeenCalled();
  expect(setSide).not.toHaveBeenCalled();
});

test('Find Online offers only results with a cover; the pick wears on save', async () => {
  await renderEdit();
  await changeCover('Look online');
  expect(lookup.search).toHaveBeenCalledWith('Dune', 'Frank Herbert');
  const results = screen.getAllByText(/^Frank Herbert · \d+ pages/);
  expect(results).toHaveLength(1);
  await act(() =>
    fireEvent.press(screen.getByText('Frank Herbert · 896 pages')),
  );
  expect(lookup.cover).toHaveBeenCalledWith(9);
  await save();
  expect(editBook).toHaveBeenLastCalledWith('b1', expect.anything(), NEW);
});

test('Remove Cover takes it off on save; the next cover goes on, never the binding (2026-12-16)', async () => {
  await renderEdit();
  await changeCover('Remove cover');
  expect(
    screen.getByText('Another cover takes its place. Save to keep it.'),
  ).toBeTruthy();
  await save();
  expect(keepWorn).toHaveBeenCalledWith('b1', OLD);
  expect(editBook).toHaveBeenLastCalledWith('b1', expect.anything(), null);
  expect(goBack).toHaveBeenCalled();
});

test('with no other cover anywhere, Remove Cover keeps it on and says so', async () => {
  editBook.mockResolvedValueOnce({ ok: true, coverKept: true });
  await renderEdit();
  await changeCover('Remove cover');
  await save();
  expect(goBack).not.toHaveBeenCalled();
  expect(
    screen.getByText('No other cover found, so this one stays.'),
  ).toBeTruthy();
});

test('Choose Binding shows the bindings; a pick saves it', async () => {
  await renderEdit();
  await changeCover('Choose a binding');
  await act(() => fireEvent.press(screen.getByRole('radio', { name: 'Moss' })));
  await save();
  expect(editBook).toHaveBeenCalledWith(
    'b1',
    expect.objectContaining({ binding: 'moss' }),
    undefined,
  );
});

test('with lookups off, Find Online is not offered', async () => {
  useAppearance.setState({ internet: 'never' });
  await renderEdit();
  await act(() => fireEvent.press(screen.getByTestId('edit-cover')));
  expect(screen.queryByText('Look online')).toBeNull();
});

test('Edit book draws its own title', async () => {
  await renderEdit();
  expect(screen.getByTestId('edit-book')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Edit book' })).toBeTruthy();
});

test('a book that is gone still leaves a way back', async () => {
  useLibrary.setState({ books: [] });
  await renderEdit();
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(goBack).toHaveBeenCalled();
});

describe('the Open Library ID (2026-12-16)', () => {
  const isbnChanged = jest.fn(async () => {});
  beforeEach(() => {
    useLibrary.setState({
      books: [{ ...dune, isbn: '9780441172719', olWork: 'OL893415W' }],
      isbnChanged,
    } as never);
  });

  test('shows the ID, and a new one asks first, then finds the cover by the work', async () => {
    await renderEdit();
    expect(screen.getByLabelText('Open Library ID').props.value).toBe(
      'OL893415W',
    );
    await act(() =>
      fireEvent.changeText(
        screen.getByLabelText('Open Library ID'),
        'OL45804W',
      ),
    );
    await save();
    expect(editBook).not.toHaveBeenCalled();
    expect(screen.getByText('Change the Open Library ID?')).toBeTruthy();
    expect(
      screen.getByText(
        'Stoddle finds this book by its Open Library ID, so its cover and details may change. Your reading, dates and notes stay as they are.',
      ),
    ).toBeTruthy();
    await act(() =>
      fireEvent.press(screen.getByText('Change and find a cover')),
    );
    expect(editBook).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ olWork: 'OL45804W' }),
      undefined,
    );
    expect(editBook.mock.calls[0][1]).not.toHaveProperty('isbn');
    expect(isbnChanged).toHaveBeenCalledWith('b1', true, true);
  });

  test('a book with no ID shows an empty field, and a bad one says how it should look', async () => {
    useLibrary.setState({ books: [dune], covers: {} });
    editBook.mockResolvedValueOnce({ ok: false, errors: ['OL_WORK_INVALID'] });
    await renderEdit();
    expect(screen.getByLabelText('Open Library ID').props.value).toBe('');
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('Open Library ID'), 'Dune'),
    );
    await save();
    await act(() => fireEvent.press(screen.getByText('Change ID')));
    expect(
      screen.getByText(
        'An Open Library ID looks like OL45804W. You can also leave it empty.',
      ),
    ).toBeTruthy();
  });
});

test('the camera beside Pages fills the count in, and nothing is saved until Save', async () => {
  useLibrary.setState({ books: [{ ...dune, owned: true }] });
  await renderEdit();
  await act(() => fireEvent.press(screen.getByLabelText('Scan the last page')));
  const { open } = usePageScan.getState();
  expect(open?.what).toBe('total');
  await act(async () => open?.onNumber?.(612));
  expect(screen.getByLabelText('Pages').props.value).toBe('612');
  expect(editBook).not.toHaveBeenCalled();
  await save();
  expect(editBook).toHaveBeenCalledWith(
    'b1',
    expect.objectContaining({ totalPages: 612 }),
    undefined,
  );
});

test('Back and a screen reader’s escape both go back', async () => {
  await renderEdit();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(goBack).toHaveBeenCalledTimes(1);
  await act(() =>
    fireEvent(screen.getByTestId('edit-book'), 'accessibilityEscape'),
  );
  expect(goBack).toHaveBeenCalledTimes(2);
});

test('a borrowed book’s cover can’t be changed', async () => {
  useLibrary.setState({ books: [{ ...dune, borrowed: true }] });
  await renderEdit();
  expect(screen.queryByText('Change cover')).toBeNull();
  expect(
    screen.getByText('It keeps the cover of the copy you borrowed.'),
  ).toBeTruthy();
});

test('a book joined from two copies lists both ISBNs', async () => {
  useLibrary.setState({
    books: [
      {
        ...dune,
        isbn: '9780441172719',
        joined: [
          { isbn: '9780340960196', pages: 604, joinedAt: Date.now() },
          { isbn: null, pages: 0, joinedAt: Date.UTC(2020, 5, 5, 12) },
        ],
      },
    ],
  });
  await renderEdit();
  expect(screen.getByText('Joined from 3 copies')).toBeTruthy();
  expect(screen.getByText('ISBN 9780441172719')).toBeTruthy();
  expect(screen.getByText(`${dune.totalPages} pages · yours`)).toBeTruthy();
  expect(screen.getByText('ISBN 9780340960196')).toBeTruthy();
  expect(screen.getByText(/^604 pages · joined /)).toBeTruthy();
  expect(screen.getByText('No ISBN')).toBeTruthy();
  expect(screen.getByText(/^joined .*2020/)).toBeTruthy();
});

test('a book that was never joined shows only its own ISBN', async () => {
  await renderEdit();
  expect(screen.getByTestId('edit-isbn')).toBeTruthy();
  expect(screen.queryByText(/^Joined from/)).toBeNull();
});

test('a swipe in from the left edge does what Back does, asking first', async () => {
  await renderEdit();
  await swipeBack('edit-book');
  expect(goBack).toHaveBeenCalledTimes(1);
  await act(() => fireEvent.changeText(screen.getByLabelText('Title'), 'New'));
  await swipeBack('edit-book');
  expect(goBack).toHaveBeenCalledTimes(1);
});
