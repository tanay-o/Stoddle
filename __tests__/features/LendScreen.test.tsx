// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { LibraryBook } from '../../src/domain/library';
import type { Loan } from '../../src/domain/loans';
import { LendScreen } from '../../src/features/loans/LendScreen';
import { useLibrary } from '../../src/stores/library';
import { useBookPages } from '../../src/stores/bookPages';
import { useFriends } from '../../src/stores/friends';
import type { LoanWeight } from '../../src/stores/loanFiles';
import { dayAndMonth } from '../../src/features/loans/transferWords';
import { useTransferPage } from '../../src/stores/transferPage';
import { useLoans } from '../../src/stores/loans';
import { useQuotes } from '../../src/stores/quotes';

jest.mock('../../src/features/nearbyGate', () => ({
  ensureNearby: async () => true,
}));
const mockWeigh = jest.fn(
  async (_: string, pick: { pages: string[] }): Promise<LoanWeight> => ({
    sides: [],
    copy: 0,
    pages: pick.pages.length,
    quotes: 0,
    words: 0,
    earlier: 0,
    all: 0,
  }),
);
jest.mock('../../src/stores/loanFiles', () => ({
  ...jest.requireActual('../../src/stores/loanFiles'),
  weighLoan: (id: string, pick: { pages: string[] }) => mockWeigh(id, pick),
}));
jest.mock('../../src/ui/pageTypefaces', () => ({
  loadPageTypefaces: async () => {},
}));
jest.mock('../../src/ui/bookPages', () => ({
  paintPage: () => null,
  pastOf: () => 0,
}));
jest.mock('../../src/features/log/ScanBookScreen', () => ({
  ScanBook: () => require('react').createElement('Text', null, 'SCANNER'),
}));

const book = (patch: Partial<LibraryBook>): LibraryBook => ({
  id: 'b1',
  isbn: '9780141439549',
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  binding: null,
  status: 'want',
  addedAt: 0,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: true,
  ...patch,
});

const lent: Loan = {
  id: 'L1',
  bookId: 'b2',
  role: 'lender',
  peer: { address: 'off1ana', name: 'Ana', emoji: '', colour: '' },
  profileId: 'p1',
  edition: {
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    published: null,
    publisher: null,
    coverId: null,
  },
  state: 'active',
  returnBy: null,
  progress: null,
  progressAt: null,
  extras: null,
  coverFileId: null,
  restored: false,
  createdAt: 0,
  closedAt: null,
};

beforeEach(() => {
  useLibrary.setState({
    books: [
      book({}),
      book({ id: 'b2', title: 'Dune', author: 'Frank Herbert' }),
      book({ id: 'b3', title: 'Emma', author: 'Jane Austen', isbn: null }),
      book({ id: 'b4', title: "I don't own it", owned: false }),
    ],
    covers: {},
    sessions: [],
  });
  useLoans.setState({ loans: [lent], afterDone: {} });
});

const open = (params = { friend: 'off1ana' }) =>
  render(<LendScreen params={params} onDone={jest.fn()} />);

test('opens on the list of owned books, never the camera', async () => {
  await open();
  expect(screen.queryByText('SCANNER')).toBeNull();
  expect(screen.getByText('Middlemarch')).toBeTruthy();
  expect(screen.getByText('Lent to Ana')).toBeTruthy();
  expect(screen.getByText('Scan this book to lend it')).toBeTruthy();
  expect(screen.queryByText("I don't own it")).toBeNull();
});

test('picking a ready book goes to the send form', async () => {
  await open();
  await fireEvent.press(screen.getByText('Middlemarch'));
  expect(screen.getByText('Back by')).toBeTruthy();
  expect(screen.queryByText('SCANNER')).toBeNull();
});

test('a lent book does nothing when pressed', async () => {
  await open();
  await fireEvent.press(screen.getByText('Dune'));
  expect(screen.queryByText('Back by')).toBeNull();
});

test('a book needing a scan opens the scanner', async () => {
  await open();
  await fireEvent.press(screen.getByText('Emma'));
  expect(screen.getByText('SCANNER')).toBeTruthy();
});

test('Not here? Scan the book opens the scanner', async () => {
  await open();
  await fireEvent.press(screen.getByText('Not here? Scan the book'));
  expect(screen.getByText('SCANNER')).toBeTruthy();
});

test('search filters the list', async () => {
  await open();
  await fireEvent.changeText(screen.getByLabelText('Search your books'), 'emm');
  expect(screen.queryByText('Middlemarch')).toBeNull();
  expect(screen.getByText('Emma')).toBeTruthy();
});

test('the Lend gem on a ready book skips the list', async () => {
  await open({ bookId: 'b1' } as any);
  expect(screen.getByText('Back by')).toBeTruthy();
});

const pageOf = (id: string, page: number, over = {}) => ({
  id,
  bookId: 'b1',
  page,
  kind: 'written' as const,
  text: `Words of ${page}`,
  marks: [],
  stuck: [],
  drawing: [],
  photo: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe('Send with the book', () => {
  const lend = jest.fn(async () => ({ ok: true as const, id: 'L9' }));
  const press = (role: 'button' | 'checkbox', name: string | RegExp) =>
    act(async () => {
      fireEvent.press(screen.getByRole(role, { name }));
    });
  beforeEach(() => {
    lend.mockClear();
    // It asks about a friendship that would end first; the answer is Not now.
    jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.find(b => b.text === 'Not now')?.onPress?.();
    });
    useBookPages.setState({
      load: async () => {},
      pages: {
        b1: [
          pageOf('mine', 58),
          pageOf('hers', 90, { leftBy: { name: 'Jo', loanId: 'L0' } }),
        ],
      },
    });
    useQuotes.setState({
      loaded: true,
      quotes: [
        { id: 'q1', bookId: 'b1', text: 'Keep it', page: 3, createdAt: 1 },
      ],
    });
    useFriends.setState({
      friends: [
        {
          address: 'off1ana',
          state: 'active',
          lapsesAt: Date.now() + 900 * 86_400_000,
          card: { name: 'Ana' },
        },
      ] as any,
    });
    useLoans.setState({ lend });
  });
  const openForm = async () => {
    await render(
      <LendScreen
        params={{ bookId: 'b1', friend: 'off1ana' }}
        onDone={jest.fn()}
      />,
    );
    await act(async () => {});
  };
  const sent = () => (lend.mock.calls as any[])[0][0].send;

  test('pages, quotes and words are always listed; an empty one says so', async () => {
    useBookPages.setState({ load: async () => {}, pages: {} });
    useQuotes.setState({ loaded: true, quotes: [] });
    await openForm();
    for (const title of ['Pages you added', 'Quotes', 'Words'])
      expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getAllByText('None in this book')).toHaveLength(3);
    await fireEvent.press(screen.getByText('Quotes'));
    expect(screen.queryByText('Quotes to send')).toBeNull();
  });

  test('it says where the book will be, how large it all is, and to stay near', async () => {
    mockWeigh.mockImplementation(async (_, pick) => ({
      sides: ['front', 'spine', 'back'],
      copy: 196_000,
      pages: pick.pages.length * 88_000,
      quotes: 0,
      words: 0,
      earlier: 0,
      all: 196_000 + pick.pages.length * 88_000,
    }));
    await openForm();
    expect(screen.getByText('Cover, spine and back')).toBeTruthy();
    expect(screen.getByText('196 KB in all')).toBeTruthy();
    expect(screen.getByText('about 4 minutes')).toBeTruthy();
    expect(screen.getByText(/once Ana says yes\. Stay near/)).toBeTruthy();
    expect(screen.getByText(/moves to Lent until it is back/)).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Pages you added'));
    });
    await press('checkbox', /^Page 58/);
    expect(screen.getByText('284 KB in all')).toBeTruthy();
    await press('button', 'Offer it to Ana');
    expect(useTransferPage.getState().loanId).toBe('L9');
  });

  test('Back by opens its choices, and says the day chosen', async () => {
    await openForm();
    expect(screen.getByText('No date')).toBeTruthy();
    expect(screen.queryByText('3 months')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByText('Back by'));
    });
    await act(async () => {
      fireEvent.press(screen.getByText('3 months'));
    });
    await press('button', 'Offer it to Ana');
    const { returnBy } = (lend.mock.calls as any[])[0][0];
    expect(returnBy).toBeGreaterThan(Date.now() + 80 * 86_400_000);
    expect(screen.getByText(dayAndMonth(returnBy))).toBeTruthy();
  });

  test('nothing goes unless it is ticked', async () => {
    await openForm();
    await press('button', 'Offer it to Ana');
    expect(sent()).toEqual({
      pages: [],
      quotes: [],
      words: [],
      earlier: false,
    });
  });

  test('ticked pages and quotes go; what a friend left isn’t among the reader’s own', async () => {
    await openForm();
    await act(async () => {
      fireEvent.press(screen.getByText('Pages you added'));
    });
    expect(screen.queryByText('Page 90')).toBeNull();
    await press('checkbox', /^Page 58/);
    expect(screen.getByText('1 of 1')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Quotes'));
    });
    await press('checkbox', /Keep it/);
    await press('button', 'Offer it to Ana');
    expect(sent()).toMatchObject({
      pages: ['mine'],
      quotes: [{ text: 'Keep it', page: 3 }],
    });
  });

  test('what earlier readers left is offered only when one said later readers may see it', async () => {
    const back = {
      ...lent,
      id: 'L0',
      bookId: 'b1',
      state: 'returned' as const,
    };
    useLoans.setState({ loans: [back] });
    await openForm();
    expect(screen.queryByText('What earlier readers left')).toBeNull();
    await act(async () => {
      useLoans.setState({
        loans: [{ ...back, pass: { later: true, name: false } }],
      });
    });
    expect(screen.getByText('What earlier readers left')).toBeTruthy();
  });
});
