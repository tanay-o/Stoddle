// SPDX-License-Identifier: AGPL-3.0-or-later
/** A friend's copy, lent to you (1.2, F24). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LibraryBook } from '../../src/domain/library';
import type { LentCopy } from '../../src/domain/loanFiles';
import type { Loan } from '../../src/domain/loans';
import type { OwnPage } from '../../src/domain/bookPages';
import { LentCopyScreen } from '../../src/features/log/LentCopyScreen';
import { useLentCopy } from '../../src/stores/loanFiles';
import { useLibrary } from '../../src/stores/library';
import { useBookPages } from '../../src/stores/bookPages';
import { useBookPicks } from '../../src/stores/bookPicks';
import { useLoans } from '../../src/stores/loans';
import { useQuotes } from '../../src/stores/quotes';
import { useWords } from '../../src/stores/words';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock('../../src/ui/bookSkin', () => {
  const image = { makeShaderOptions: () => null };
  return {
    SKIN_SCALE: 1,
    makeSkin: () => ({
      strip: image,
      inside: image,
      edges: image,
      page: image,
    }),
  };
});
jest.mock('../../src/ui/pageTypefaces', () => ({
  loadPageTypefaces: async () => {},
}));
jest.mock('../../src/ui/bookPages', () => {
  const paper = () => ({ makeShaderOptions: () => null });
  return { paintPage: paper, paintBack: paper, pastOf: () => 0 };
});
jest.mock('../../src/stores/loanFiles', () => ({
  ...jest.requireActual('../../src/stores/loanFiles'),
  useLentCopy: jest.fn(),
}));
jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographPage: jest.fn(),
}));

const FRONT = 'data:image/jpeg;base64,/9j/FRONT';
const goBack = jest.fn();
const navigate = jest.fn();

const dune: LibraryBook = {
  id: 'b1',
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 544,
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
  owned: false,
};

const page = (id: string, at: number) => ({
  id,
  page: at,
  kind: 'written' as const,
  text: `Words of ${id}`,
  marks: [],
  stuck: [],
  drawing: [],
  photo: null,
});
const mine: OwnPage = {
  ...page('mine', 30),
  bookId: 'b1',
  createdAt: 1,
  updatedAt: 1,
};
const lent: LentCopy = {
  front: FRONT,
  spine: null,
  back: null,
  condition: 'read',
  quotes: [],
  words: [],
  earlier: [],
  pages: [{ ...page('hers', 10), earlier: null }],
};
const loan = (state: Loan['state']): Loan => ({
  id: 'L1',
  bookId: 'b1',
  role: 'borrower',
  peer: { address: 'off1tanvi', name: 'Tanvi', emoji: '', colour: '' },
  profileId: 'p1',
  edition: {
    isbn: '9780441013593',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 544,
    published: null,
    publisher: null,
    coverId: null,
  },
  state,
  returnBy: null,
  progress: null,
  progressAt: null,
  extras: null,
  coverFileId: null,
  restored: false,
  createdAt: 0,
  closedAt: null,
});

async function open(loanId: string | null = 'L1') {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <LentCopyScreen
          navigation={
            {
              goBack,
              navigate,
              canGoBack: () => true,
              getParent: () => undefined,
            } as any
          }
          route={{ params: { id: 'b1', loanId } } as any}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
}
const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });

beforeEach(() => {
  jest.clearAllMocks();
  useLibrary.setState({ books: [dune], covers: { b1: FRONT } });
  useQuotes.setState({ quotes: [], loaded: true });
  useWords.setState({ words: [], loaded: true });
  useBookPicks.setState({ picks: [], loaded: true });
  useBookPages.setState({ pages: {}, stuck: {}, load: async () => {} });
  useLoans.setState({ loans: [loan('active')] });
  jest.mocked(useLentCopy).mockImplementation(id => (id ? lent : null));
});

test("the owner's pages can only be read; the borrower's own can be edited", async () => {
  useBookPages.setState({ pages: { b1: [mine] } });
  await open();
  expect(screen.getByText("Tanvi's copy")).toBeTruthy();
  await press('Open the book');
  await screen.findByTestId('inside-copy');
  expect(screen.getByText("Tanvi's page")).toBeTruthy();
  for (const name of ['Edit page', 'Delete', 'Take out of the book'])
    expect(screen.queryByRole('button', { name })).toBeNull();
  await press('Next page');
  expect(screen.getByText('Page 30')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edit page' })).toBeTruthy();
});

test('it closes when the book goes back while it is open', async () => {
  await open();
  expect(goBack).not.toHaveBeenCalled();
  await act(async () => useLoans.setState({ loans: [loan('returned')] }));
  expect(goBack).toHaveBeenCalled();
});

test('once the book is back only your own pages are there', async () => {
  useLoans.setState({ loans: [loan('returned')] });
  useBookPages.setState({ pages: { b1: [mine] } });
  await open(null);
  expect(screen.getByText('Your pages')).toBeTruthy();
  await press('Open the book');
  await screen.findByTestId('inside-copy');
  expect(screen.getByText('Page 30')).toBeTruthy();
  expect(screen.queryByText("Tanvi's page")).toBeNull();
});

test('a swipe in from the left edge goes back', async () => {
  goBack.mockClear();
  await open();
  await swipeBack('lent-copy');
  expect(goBack).toHaveBeenCalledTimes(1);
});
