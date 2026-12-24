// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  fireEvent,
  render as rtlRender,
  screen,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Loan } from '../../src/domain/loans';
import type { LibraryBook } from '../../src/domain/library';
import { BookLoans, LoanRequests } from '../../src/features/loans/LoanViews';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';

const book: LibraryBook = {
  id: 'b1',
  isbn: '9780141439549',
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  binding: null,
  status: 'reading',
  addedAt: 0,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: 4,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: false,
};

const loan = (patch: Partial<Loan>): Loan => ({
  id: 'L1',
  bookId: 'b1',
  role: 'borrower',
  peer: { address: 'off1dev', name: 'Dev', emoji: '', colour: '' },
  profileId: 'p1',
  edition: {
    isbn: book.isbn!,
    title: 'Middlemarch',
    author: 'George Eliot',
    totalPages: 880,
    published: '2003',
    publisher: 'Penguin',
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
  ...patch,
});

const render = (ui: React.ReactElement) =>
  rtlRender(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      {ui}
    </SafeAreaProvider>,
  );

beforeEach(() => {
  useLibrary.setState({ books: [book], sessions: [] });
});

test('a borrowed book shows its lender and Give back, with only the rating to send', async () => {
  useLoans.setState({ loans: [loan({})], afterDone: {} });
  await render(<BookLoans bookId="b1" />);
  expect(screen.getByText('Borrowed from Dev')).toBeTruthy();
  await fireEvent.press(screen.getByText('Give back'));
  expect(screen.getByText('Rating')).toBeTruthy();
  expect(screen.queryByText('Quotes')).toBeNull();
});

test('a returned unfinished book asks where it goes', async () => {
  useLoans.setState({
    loans: [loan({ state: 'returned', closedAt: 1 })],
    afterDone: {},
  });
  await render(<BookLoans bookId="b1" />);
  expect(screen.getByText('Leave it where it is')).toBeTruthy();
});

test('requests list offers to me, and books given back to me', async () => {
  useLoans.setState({
    loans: [
      loan({ state: 'offered' }),
      loan({
        id: 'L2',
        role: 'lender',
        state: 'giving_back',
        peer: { address: 'off1ana', name: 'Ana', emoji: '', colour: '' },
      }),
      loan({ id: 'L3', state: 'active' }),
    ],
    afterDone: {},
  });
  await render(<LoanRequests />);
  expect(
    screen.getByText('Dev wants to lend you Middlemarch (Penguin, 2003)'),
  ).toBeTruthy();
  expect(screen.getByText('Ana is giving back Middlemarch')).toBeTruthy();
  expect(screen.getByText('I have it back')).toBeTruthy();
  expect(screen.queryByText('Borrowed from Dev')).toBeNull();
});
