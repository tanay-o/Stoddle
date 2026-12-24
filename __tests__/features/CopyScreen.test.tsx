// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your copy's page (1.2, F27). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { BookCopy } from '../../src/domain/bookCopy';
import type { LibraryBook } from '../../src/domain/library';
import { CopyScreen } from '../../src/features/log/CopyScreen';
import { choosePhoto } from '../../src/features/photoPicker';
import { useBookCopies } from '../../src/stores/bookCopies';
import { useLibrary } from '../../src/stores/library';

jest.mock('../../src/features/photoPicker', () => ({
  choosePhoto: jest.fn(),
  photoErrorCode: () => 'camera',
}));

const FRONT = 'data:image/jpeg;base64,/9j/FRONT';
const goBack = jest.fn();
const setSide = jest.fn(async () => {});
const setStory = jest.fn(async () => {});
const choose = choosePhoto as jest.Mock;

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
      <CopyScreen
        navigation={{ goBack, canGoBack: () => true } as any}
        route={{ params: { id: 'b1' } } as any}
      />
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
  choose.mockReset();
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
  expect(screen.getByLabelText('Front, the app’s best guess')).toBeTruthy();
  expect(screen.getByLabelText('Spine, not photographed yet')).toBeTruthy();
  expect(screen.getByLabelText('Back, not photographed yet')).toBeTruthy();
  expect(screen.getByText('Not set')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add a note' })).toBeTruthy();
});

test('Photograph my copy goes round the sides still missing, and stops on Cancel', async () => {
  choose
    .mockResolvedValueOnce('data:new-front')
    .mockResolvedValueOnce('data:new-spine')
    .mockResolvedValueOnce(null);
  await open();
  await press('Photograph my copy');
  expect(choose.mock.calls.map(call => [call[0], call[1]])).toEqual([
    ['camera', 'cover'],
    ['camera', 'spine'],
    ['camera', 'cover'],
  ]);
  expect(setSide.mock.calls).toEqual([
    ['b1', 'front', 'data:new-front'],
    ['b1', 'spine', 'data:new-spine'],
  ]);
});

test('a photographed front is not asked for again', async () => {
  choose.mockResolvedValue(null);
  await open({ frontSource: 'photo' });
  await press('Photograph my copy');
  expect(choose.mock.calls[0]!.slice(0, 2)).toEqual(['camera', 'spine']);
});

test('one side is retaken from the photo library', async () => {
  choose.mockResolvedValueOnce('data:back');
  await open({ back: 'data:old' });
  await press('Back, photographed');
  await press('Choose Photo');
  await settle();
  expect(choose.mock.calls[0]!.slice(0, 2)).toEqual(['library', 'cover']);
  expect(setSide).toHaveBeenCalledWith('b1', 'back', 'data:back');
});

test('a refused camera says what to do', async () => {
  choose.mockRejectedValueOnce(new Error('no'));
  await open();
  await press('Photograph my copy');
  expect(
    screen.getByText('Allow the camera in Settings to photograph your copy.'),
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
  await press('Not Set');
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
