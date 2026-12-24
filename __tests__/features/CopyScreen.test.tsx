// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your copy's page (1.2, F27). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { BookCopy } from '../../src/domain/bookCopy';
import type { LibraryBook } from '../../src/domain/library';
import { CopyScreen } from '../../src/features/log/CopyScreen';
import { photographCopy } from '../../src/features/scan/openBookPhoto';
import { useBookCopies } from '../../src/stores/bookCopies';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';

jest.mock('../../src/ui/bookSkin', () => {
  const image = { makeShaderOptions: () => null };
  return {
    SKIN_SCALE: 1,
    makeSkin: () => ({ strip: image, inside: image, edges: image, page: image }),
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
  photographCopy: jest.fn(),
}));

const FRONT = 'data:image/jpeg;base64,/9j/FRONT';
const goBack = jest.fn();
const setSide = jest.fn(async () => {});
const setStory = jest.fn(async () => {});
const photograph = jest.mocked(photographCopy);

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
            { goBack, canGoBack: () => true, getParent: () => undefined } as any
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
/** A sheet's choice runs once the sheet has gone. */
const settle = () => act(() => new Promise<void>(d => setTimeout(d, 400)));

beforeEach(() => {
  jest.clearAllMocks();
  photograph.mockReset();
  photograph.mockResolvedValue();
  useLibrary.setState({ books: [dune], covers: { b1: FRONT } });
  useBookCopies.setState({
    copies: {},
    load: jest.fn(async () => {}),
    setSide,
    setStory,
  });
});

test('a copy just marked as owned: a front, two sides to photograph, no story yet', async () => {
  await open();
  expect(screen.getByRole('header', { name: 'Your copy' })).toBeTruthy();
  expect(screen.getByText('Frank Herbert · 544 pages')).toBeTruthy();
  expect(screen.getByLabelText("Front, Stoddle's best guess")).toBeTruthy();
  expect(screen.getByLabelText('Spine, not photographed yet')).toBeTruthy();
  expect(screen.getByLabelText('Back, not photographed yet')).toBeTruthy();
  expect(screen.getByText('Not set')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add a note' })).toBeTruthy();
});

test('Photograph my copy goes round the sides still missing, and keeps each', async () => {
  await open();
  await press('Photograph my copy');
  const request = photograph.mock.calls[0]![0];
  expect(request).toMatchObject({
    source: 'camera',
    take: ['front', 'spine', 'back'],
    have: { front: FRONT },
    pages: 544,
  });
  await request.onPhoto('spine', 'data:new-spine');
  expect(setSide).toHaveBeenCalledWith('b1', 'spine', 'data:new-spine');
});

test('a photographed front is not asked for again', async () => {
  await open({ frontSource: 'photo' });
  await press('Photograph my copy');
  expect(photograph.mock.calls[0]![0].take).toEqual(['spine', 'back']);
});

test('one side is retaken from the photo library', async () => {
  await open({ back: 'data:old' });
  await press('Back, photographed');
  await press('Choose a photo');
  await settle();
  expect(photograph.mock.calls[0]![0]).toMatchObject({
    source: 'library',
    take: ['back'],
  });
});

test('a refused library says what to do', async () => {
  photograph.mockRejectedValueOnce({ code: 'E_NO_LIBRARY_PERMISSION' });
  await open();
  await press('Photograph my copy');
  expect(
    screen.getByText('To choose a photo, allow photos in Settings.'),
  ).toBeTruthy();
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

test('its condition is chosen, and taken off again', async () => {
  await open({ condition: 'good' });
  await press('Condition, Good');
  await press('Well read');
  expect(setStory).toHaveBeenLastCalledWith('b1', { condition: 'read' });
  await press('Condition, Good');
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
