// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { LibraryBook } from '../../src/domain/library';
import type { Loan } from '../../src/domain/loans';
import { LendScreen } from '../../src/features/loans/LendScreen';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';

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
  expect(screen.getByText(/Due back/i)).toBeTruthy();
  expect(screen.queryByText('SCANNER')).toBeNull();
});

test('a lent book does nothing when pressed', async () => {
  await open();
  await fireEvent.press(screen.getByText('Dune'));
  expect(screen.queryByText(/Due back/i)).toBeNull();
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
  expect(screen.getByText(/Due back/i)).toBeTruthy();
});
