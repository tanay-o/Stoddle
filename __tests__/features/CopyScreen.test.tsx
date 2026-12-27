// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your copy's page (1.2, F27). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { BookCopy } from '../../src/domain/bookCopy';
import type { LibraryBook } from '../../src/domain/library';
import { CopyScreen } from '../../src/features/log/CopyScreen';
import { useBookCopies } from '../../src/stores/bookCopies';
import { useLibrary } from '../../src/stores/library';
import { useBookPages } from '../../src/stores/bookPages';
import { useBookPicks } from '../../src/stores/bookPicks';
import { useLoans } from '../../src/stores/loans';
import { useQuotes } from '../../src/stores/quotes';
import { useWords } from '../../src/stores/words';
import { photographCopy } from '../../src/features/scan/openBookPhoto';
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
jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographPage: jest.fn(),
  photographCopy: jest.fn(async () => {}),
}));

const FRONT = 'data:image/jpeg;base64,/9j/FRONT';
const goBack = jest.fn();
const navigate = jest.fn();
const setStory = jest.fn(async () => {});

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
  owned: true,
};
const copy = (over: Partial<BookCopy> = {}): BookCopy => ({
  bookId: 'b1',
  front: FRONT,
  frontSource: 'guess',
  spine: null,
  back: null,
  cameFrom: null,
  condition: null,
  updatedAt: 1,
  ...over,
});

async function open(over: Partial<BookCopy> = {}) {
  useBookCopies.setState({ copies: { b1: copy(over) } });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <CopyScreen
          navigation={
            {
              goBack,
              navigate,
              canGoBack: () => true,
              getParent: () => undefined,
            } as any
          }
          route={{ params: { id: 'b1' } } as any}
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
  useLoans.setState({ loans: [] });
  useBookCopies.setState({
    copies: {},
    load: jest.fn(async () => {}),
    setStory,
  });
});

test('a copy just marked as owned: counts, Edit, no story yet', async () => {
  await open();
  expect(screen.getByRole('header', { name: 'Your copy' })).toBeTruthy();
  expect(screen.getByText('Frank Herbert · 544 pages')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Quotes, 0' })).toBeTruthy();
  await press('Edit');
  expect(navigate).toHaveBeenCalledWith('EditBook', {
    id: 'b1',
    focus: 'copy',
  });
  expect(screen.getByText('Not set')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add a note' })).toBeTruthy();
});

test('where it came from is written and saved', async () => {
  await open();
  await press('Add a note');
  await act(async () => {
    fireEvent.changeText(screen.getByLabelText('Note'), 'The market');
  });
  await press('Save');
  expect(setStory).toHaveBeenCalledWith('b1', { cameFrom: 'The market' });
});

test('a note already there opens to be changed', async () => {
  await open({ cameFrom: 'A gift' });
  await press('Where it came from: A gift');
  expect(screen.getByLabelText('Note').props.value).toBe('A gift');
});

test('its condition is slid between five stages, and taken off again', async () => {
  await open({ condition: 'good' });
  await press('Condition, Good');
  const bar = screen.getByTestId('stage-bar');
  expect(bar.props.accessibilityValue).toEqual({ text: 'Good' });
  await act(async () => {
    fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 428 } } });
  });
  const at = (x: number) => ({ nativeEvent: { locationX: x, pageX: x + 20 } });
  await act(async () => {
    fireEvent(bar, 'responderGrant', at(214));
  });
  await act(async () => {
    fireEvent(screen.getByTestId('stage-bar'), 'responderMove', at(320));
  });
  // Nothing is saved while the finger is down.
  expect(setStory).not.toHaveBeenCalled();
  expect(screen.getByText('A little worn')).toBeTruthy();
  await act(async () => {
    fireEvent(screen.getByTestId('stage-bar'), 'responderRelease', at(900));
  });
  expect(setStory).toHaveBeenCalledTimes(1);
  expect(setStory).toHaveBeenLastCalledWith('b1', { condition: 'read' });
  // The menu is still open.
  await press('Not set');
  expect(setStory).toHaveBeenLastCalledWith('b1', { condition: null });
});

test('Back and a screen reader’s escape go back', async () => {
  await open();
  await press('Back');
  await act(async () => {
    fireEvent(screen.getByTestId('copy-page'), 'accessibilityEscape');
  });
  expect(goBack).toHaveBeenCalledTimes(2);
});

test('a tap on the book opens it, with what its borrowers left', async () => {
  const loan = (over: object) => ({
    id: 'l1',
    bookId: 'b1',
    role: 'lender',
    peer: { name: 'Jonah' },
    extras: { quotes: [{ text: 'Fear is the mind-killer.', page: 8 }] },
    ...over,
  });
  useLoans.setState({
    loans: [
      loan({}),
      loan({ id: 'l2', bookId: 'other', peer: { name: 'Sam' } }),
      loan({ id: 'l3', role: 'borrower', peer: { name: 'Maya' } }),
    ] as any,
  });
  await open({ cameFrom: 'The market' });
  await act(async () => {
    fireEvent(screen.getByLabelText('Dune, cover'), 'accessibilityTap');
  });
  expect(await screen.findByTestId('inside-copy')).toBeTruthy();
  expect(
    screen.getByLabelText(
      'Where it came from, Only you see this page. The market',
    ),
  ).toBeTruthy();
  await press('Next page');
  expect(screen.getByText('Left by Jonah')).toBeTruthy();
  await press('Next page');
  expect(screen.getByText('An empty page')).toBeTruthy();
});

test('quotes, words and pages are counted with what friends left, and a tap opens each', async () => {
  useQuotes.setState({
    quotes: [
      { id: 'q1', bookId: 'b1', text: 'Mine', page: 3, createdAt: 1 },
      { id: 'q2', bookId: 'other', text: 'Not here', page: 3, createdAt: 1 },
    ],
  });
  useBookPicks.setState({
    picks: [{ bookId: 'b1', kind: 'quote', ref: 'q1', createdAt: 1 }],
  });
  useBookPages.setState({
    pages: {
      b1: [
        {
          id: 'p1',
          bookId: 'b1',
          page: 9,
          kind: 'written',
          text: 'Hello',
          marks: [],
          stuck: [],
          drawing: [],
          photo: null,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    },
  });
  useLoans.setState({
    loans: [
      {
        id: 'l1',
        bookId: 'b1',
        role: 'lender',
        peer: { name: 'Jonah' },
        extras: { quotes: [{ text: 'His', page: 8 }] },
      },
    ] as any,
  });
  await open({ cameFrom: 'The market' });
  expect(screen.getByRole('button', { name: 'Words, 0' })).toBeTruthy();
  expect(screen.getByText('1 quote is a page in the book')).toBeTruthy();
  await press('Quotes, 2');
  expect(navigate).toHaveBeenCalledWith('CopyPicks', {
    id: 'b1',
    what: 'quotes',
  });
  // Pages opens the book at the first of the reader's own.
  await press('Pages, 1');
  expect(await screen.findByTestId('inside-copy')).toBeTruthy();
  expect(screen.getByText('Your page')).toBeTruthy();
});

test('a swipe in from the left edge goes back', async () => {
  await open();
  await swipeBack('copy-page');
  expect(goBack).toHaveBeenCalledTimes(1);
});

describe('photos still missing', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('a guessed front counts as missing, and the mark takes what is', async () => {
    await open({ back: 'data:back' });
    await press('Front and spine missing');
    await press('Take the photos');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(photographCopy).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'camera',
        take: ['front', 'spine'],
        skipFront: true,
        pages: 544,
      }),
    );
  });

  test('a photo that does not work is said on the page', async () => {
    jest
      .mocked(photographCopy)
      .mockRejectedValueOnce(Object.assign(new Error('no'), {}));
    await open({ frontSource: 'photo', back: 'data:back' });
    await press('Spine missing');
    await press('Take the photo');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByText("That photo didn't work. Try again.")).toBeTruthy();
  });

  test('with all three there is no mark', async () => {
    await open({
      frontSource: 'photo',
      spine: 'data:spine',
      back: 'data:back',
    });
    expect(screen.queryByLabelText(/missing$/)).toBeNull();
  });
});
