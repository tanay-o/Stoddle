// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  act,
  fireEvent,
  render as rtlRender,
  screen,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Loan } from '../../src/domain/loans';
import type { LibraryBook } from '../../src/domain/library';
import { BookLoans, LoanRequests } from '../../src/features/loans/LoanViews';
import { useBookPages } from '../../src/stores/bookPages';
import { useLibrary } from '../../src/stores/library';
import { useLoanFiles } from '../../src/stores/loanFiles';
import { useLoans } from '../../src/stores/loans';

jest.mock('../../src/features/nearbyGate', () => ({
  ensureNearby: async () => true,
}));
jest.mock('../../src/ui/bookPages', () => ({
  paintPage: () => null,
  pastOf: () => 0,
}));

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
  useBookPages.setState({ pages: {}, load: async () => {} });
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

const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
const file = (name: string, label: string, done: boolean) => ({
  loanId: 'L1',
  name,
  way: 'out' as const,
  kind: 'page' as const,
  label,
  place: 5,
  done,
});

test('the lender sees what has arrived and what waits', async () => {
  useLoans.setState({
    loans: [loan({ role: 'lender', peerFiles: true })],
    afterDone: {},
  });
  useLoanFiles.setState({
    files: { L1: [file('a', 'The cover', true), file('b', 'Page 58', false)] },
  });
  await render(<BookLoans bookId="b1" />);
  expect(screen.getByText('1 of 2 sent. Keep both phones close.')).toBeTruthy();
  await press('Sent with the book');
  expect(screen.getByLabelText('The cover, Dev has this')).toBeTruthy();
  expect(screen.getByLabelText('Page 58, Waiting its turn')).toBeTruthy();
});

test('pages still on their way are said on both phones, also once the book is back', async () => {
  const back = {
    state: 'returned' as const,
    closedAt: Date.now(),
    pagesBack: 3,
  };
  const page = (name: string, way: 'in' | 'out', done: boolean) => ({
    ...file(name, 'Page 58', done),
    kind: 'left' as const,
    way,
  });
  useLoans.setState({
    loans: [loan({ ...back, peerFiles: true })],
    afterDone: { L1: true },
  });
  useLoanFiles.setState({
    files: { L1: [page('a', 'out', true), page('b', 'out', false)] },
  });
  await render(<BookLoans bookId="b1" />);
  expect(
    screen.getByText('1 of 2 pages sent. Keep both phones close.'),
  ).toBeTruthy();
  await act(async () => {
    useLoans.setState({
      loans: [loan({ ...back, role: 'lender', peerFiles: true })],
    });
    useLoanFiles.setState({ files: { L1: [page('a', 'in', true)] } });
  });
  expect(screen.getByText('Back from Dev')).toBeTruthy();
  expect(
    screen.getByText('1 of 3 pages from Dev are here. Keep both phones close.'),
  ).toBeTruthy();
  await act(async () => {
    useLoanFiles.setState({
      files: { L1: ['a', 'b', 'c'].map(n => page(n, 'in', true)) },
    });
  });
  expect(screen.queryByText(/Keep both phones close/)).toBeNull();
});

test('a friend on an older Stoddle gets only the cover, and the lender is told', async () => {
  useLoans.setState({ loans: [loan({ role: 'lender' })], afterDone: {} });
  useLoanFiles.setState({ files: { L1: [file('a', 'The cover', false)] } });
  await render(<BookLoans bookId="b1" />);
  expect(
    screen.getByText('Only the cover goes until Dev updates Stoddle.'),
  ).toBeTruthy();
});

test('a borrowed copy opens from the book; from a chat there is no way there', async () => {
  const onOpenCopy = jest.fn();
  useLoans.setState({ loans: [loan({})], afterDone: {} });
  await render(<BookLoans bookId="b1" onOpenCopy={onOpenCopy} />);
  await press("Open Dev's copy");
  expect(onOpenCopy).toHaveBeenCalledWith('L1');
});

test('later readers see nothing unless both switches say so, and only from a phone that knows them', async () => {
  const giveBack = jest.fn(async () => {});
  useLoans.setState({
    loans: [loan({ peerFiles: true })],
    afterDone: {},
    giveBack,
  });
  await render(<BookLoans bookId="b1" />);
  await press('Give back');
  const rating = screen.getByRole('switch', { name: 'Rating' });
  const later = screen.getByRole('switch', {
    name: 'Let later readers see these',
  });
  expect(screen.queryByText('With my name')).toBeNull();
  await act(async () => {
    fireEvent(rating, 'valueChange', true);
    fireEvent(later, 'valueChange', true);
  });
  expect(screen.getByText('With my name')).toBeTruthy();
  const buttons = screen.getAllByRole('button', { name: 'Give back' });
  await act(async () => {
    fireEvent.press(buttons[buttons.length - 1]!);
  });
  expect(giveBack).toHaveBeenCalledWith(
    'L1',
    expect.objectContaining({ rating: true, review: false }),
    { pages: [], pass: { later: true, name: false } },
  );
});

test('the borrower can stop showing the lender the page they are on', async () => {
  const showPage = jest.fn(async () => {});
  useLoans.setState({ loans: [loan({})], showPage });
  await render(<BookLoans bookId="b1" />);
  const row = screen.getByRole('switch', { name: "Show the page I'm on" });
  expect(row.props.value).toBe(true);
  expect(screen.getByText('Dev sees how far you are')).toBeTruthy();
  await fireEvent(row, 'valueChange', false);
  expect(showPage).toHaveBeenCalledWith('L1', false);

  await act(async () => {
    useLoans.setState({ loans: [loan({ pageHidden: true })] });
  });
  expect(screen.getByText("Dev can't see how far you are")).toBeTruthy();
  await act(async () => {
    useLoans.setState({ loans: [loan({ role: 'lender' })] });
  });
  expect(screen.queryByText("Show the page I'm on")).toBeNull();
});
