// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { AppState, Keyboard } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { PageLine } from '../../src/domain/pageText';
import { ScanPageHost } from '../../src/features/scan/ScanPage';
import { photoPath, readPage } from '../../src/native/pageText';
import { useLibrary } from '../../src/stores/library';
import { usePageScan } from '../../src/stores/pageScan';
import type { PageScanRequest } from '../../src/stores/pageScan';
import { useQuotes } from '../../src/stores/quotes';
import { useWords } from '../../src/stores/words';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/native/pageText', () => ({
  photoPath: jest.fn(),
  readPage: jest.fn(),
}));
const mockPhoto = { saveToFileAsync: jest.fn(), dispose: jest.fn() };
const mockCapture = jest.fn();
let mockAllowed = true;
jest.mock('react-native-vision-camera', () => ({
  Camera: (props: object) =>
    require('react').createElement('View', { testID: 'camera', ...props }),
  useCameraDevice: () => ({ id: 'back', hasTorch: true }),
  useCameraPermission: () => ({
    hasPermission: mockAllowed,
    canRequestPermission: false,
    requestPermission: jest.fn(),
  }),
  usePhotoOutput: () => ({ capturePhoto: mockCapture }),
}));

const line = (text: string, y: number): PageLine => ({
  text,
  x: 0.1,
  y,
  width: 0.8,
  height: 0.02,
  confidence: 1,
});
const PAGE = [
  line('The rain had stopped before the', 0.1),
  line('ferry left, and nobody on the', 0.15),
  line('quay looked up to see it go.', 0.2),
  { ...line('57', 0.9), x: 0.48, width: 0.04 },
];
const NO_NUMBER = PAGE.slice(0, 3);

const add = jest.fn(async () => null);
const addWord = jest.fn(async () => null);

async function open(over: Partial<PageScanRequest> = {}) {
  await render(
    <GestureHandlerRootView>
      <ScanPageHost />
    </GestureHandlerRootView>,
  );
  await act(async () =>
    usePageScan
      .getState()
      .show({ bookId: 'b1', what: 'page', page: 40, ...over }),
  );
  await act(async () => jest.advanceTimersByTime(500));
}
async function take() {
  await fireEvent.press(screen.getByLabelText('Take the photo'));
  await act(async () => {});
}
/** The dial rolls away before the scanner closes. */
async function leaveBy(label: string) {
  await fireEvent.press(screen.getByText(label));
  await act(async () => jest.advanceTimersByTime(700));
}
const found = (...pages: PageLine[][]) =>
  jest.mocked(readPage).mockResolvedValue({ pages, aimed: 0 });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockAllowed = true;
  mockCapture.mockResolvedValue(mockPhoto);
  jest.mocked(photoPath).mockResolvedValue('/cache/page.jpg');
  found(PAGE);
  usePageScan.setState({ open: null });
  useLibrary.setState({
    books: [{ id: 'b1', title: 'Ferry', totalPages: 200, owned: true } as any],
  });
  useQuotes.setState({ add } as any);
  useWords.setState({ add: addWord, words: [], loaded: true } as any);
});
afterEach(() => jest.useRealTimers());

test('a photo gives the page number, and the lines tapped are kept as one quote', async () => {
  await open();
  await take();
  expect(mockPhoto.saveToFileAsync).toHaveBeenCalledWith('/cache/page.jpg');
  expect(mockPhoto.dispose).toHaveBeenCalled();
  expect(screen.getByLabelText('Type the page, 57')).toBeTruthy();
  expect(screen.getByText('of 200')).toBeTruthy();
  expect(screen.getByText('Tap the lines to keep')).toBeTruthy();
  await fireEvent.press(screen.getByText(/^The rain/));
  await fireEvent.press(screen.getByText(/^ferry left/));
  expect(add).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Keep quote · 2 lines'));
  expect(add).toHaveBeenCalledTimes(1);
  expect(add).toHaveBeenCalledWith(
    'b1',
    {
      text: 'The rain had stopped before the ferry left, and nobody on the',
      page: 57,
    },
    200,
  );
  expect(screen.getByText('Quote kept')).toBeTruthy();
});

test('Edit changes the lines in their place, and Cancel puts them back', async () => {
  await open();
  await take();
  await fireEvent.press(screen.getByText(/^The rain/));
  await fireEvent.press(screen.getByLabelText('Edit'));
  await fireEvent.changeText(screen.getByLabelText('Line 1'), 'Wrong');
  // Only the keyboard has a Cancel: the scanner's own way out is Back.
  await fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByText('The rain had stopped before the')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Edit'));
  await fireEvent.changeText(screen.getByLabelText('Line 1'), 'The snow had');
  await fireEvent.press(screen.getAllByText('Done').pop()!);
  await fireEvent.press(screen.getByText('Keep quote · 1 line'));
  expect(add).toHaveBeenCalledWith(
    'b1',
    { text: 'The snow had', page: 57 },
    200,
  );
});

test('the keyboard closing by itself keeps what was typed', async () => {
  const listen = jest.spyOn(Keyboard, 'addListener');
  await open();
  await take();
  await fireEvent.press(screen.getByText(/^The rain/));
  await fireEvent.press(screen.getByLabelText('Edit'));
  await fireEvent.changeText(screen.getByLabelText('Line 1'), 'The snow');
  const hide = listen.mock.calls.filter(c => c[0] === 'keyboardDidHide');
  await act(async () => hide.forEach(c => c[1]({} as any)));
  expect(screen.getByText('The snow')).toBeTruthy();
  listen.mockRestore();
});

test('a tapped word is saved with its page, once', async () => {
  await open({ mode: 'word' });
  await take();
  expect(screen.getByText('Tap a word')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('left,'));
  await fireEvent.press(screen.getByText('Keep word'));
  expect(addWord).toHaveBeenCalledWith(
    'b1',
    { word: 'left', meaning: null, page: 57 },
    200,
  );
});

test('no page number: the dial waits on the last page, and a quote is kept without one', async () => {
  found(NO_NUMBER);
  const onNumber = jest.fn();
  await open({ onNumber });
  await take();
  expect(screen.getByText('No page number')).toBeTruthy();
  expect(
    screen.getByLabelText('Page, none found').props.accessibilityValue.now,
  ).toBe(40);
  await fireEvent.press(screen.getByText(/^The rain/));
  await fireEvent.press(screen.getByText('Keep quote · 1 line'));
  expect(add).toHaveBeenCalledWith(
    'b1',
    { text: 'The rain had stopped before the', page: null },
    200,
  );
  await leaveBy('Done');
  expect(usePageScan.getState().open).toBeNull();
  expect(onNumber).not.toHaveBeenCalled();
});

test('a typed number goes back with Done, never past the end', async () => {
  const onNumber = jest.fn();
  await open({ onNumber });
  await take();
  await fireEvent.press(screen.getByLabelText('Type the page, 57'));
  await fireEvent.changeText(screen.getByLabelText('Page'), '999');
  await fireEvent(screen.getByLabelText('Page'), 'submitEditing');
  expect(screen.getByLabelText('Type the page, 200')).toBeTruthy();
  await leaveBy('Done');
  expect(onNumber).toHaveBeenCalledWith(200);
});

test('two pages: each has its own number and lines', async () => {
  found(PAGE, [
    line('Nobody spoke on the way home at all', 0.1),
    line('and the lamps were lit by seven.', 0.15),
    { ...line('58', 0.9), x: 0.48, width: 0.04 },
  ]);
  await open();
  await take();
  await fireEvent.press(screen.getByText('Right page'));
  expect(screen.getByLabelText('Type the page, 58')).toBeTruthy();
  expect(screen.queryByText(/^The rain/)).toBeNull();
});

test('the camera stays until the photo is taken, and a second tap takes no second photo', async () => {
  // Android's camera drops a photo it is taking once the camera leaves the screen.
  let taken: (photo: typeof mockPhoto) => void = () => {};
  mockCapture.mockReturnValue(new Promise(r => (taken = r)));
  await open();
  await take();
  expect(screen.getByTestId('camera')).toBeTruthy();
  expect(screen.queryByText('Reading the page…')).toBeNull();
  await take();
  expect(mockCapture).toHaveBeenCalledTimes(1);
  await act(async () => taken(mockPhoto));
  expect(screen.queryByTestId('camera')).toBeNull();
  expect(screen.getByLabelText('Type the page, 57')).toBeTruthy();
});

test('an unreadable page says what to try, and can be typed instead', async () => {
  jest.mocked(readPage).mockResolvedValue(null);
  const onType = jest.fn();
  await open({ onType });
  await take();
  expect(screen.getByText("Can't read this page")).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  expect(screen.getByLabelText('Take the photo')).toBeTruthy();
  await take();
  await fireEvent.press(screen.getByText('Type it in'));
  expect(onType).toHaveBeenCalled();
  expect(usePageScan.getState().open).toBeNull();
});

test('a result that comes after the app was put away is dropped, its photo still read and deleted', async () => {
  const state = jest.mocked(AppState.addEventListener);
  let answer: (value: any) => void = () => {};
  jest.mocked(readPage).mockReturnValue(new Promise(r => (answer = r)));
  await open();
  await take();
  expect(screen.getByText('Reading the page…')).toBeTruthy();
  await act(async () =>
    state.mock.calls.forEach(c => c[0] === 'change' && c[1]('background')),
  );
  await act(async () => answer({ pages: [PAGE], aimed: 0 }));
  expect(readPage).toHaveBeenCalledWith('/cache/page.jpg');
  expect(screen.queryByText(/^The rain/)).toBeNull();
  expect(screen.getByLabelText('Take the photo')).toBeTruthy();
});

test('the last page: its number goes back with Use', async () => {
  const onNumber = jest.fn();
  await open({ what: 'total', onNumber });
  await take();
  expect(screen.queryByText(/^The rain/)).toBeNull();
  await leaveBy('Use 57');
  expect(onNumber).toHaveBeenCalledWith(57);
});

test('camera off: Settings, or type it in', async () => {
  mockAllowed = false;
  const onType = jest.fn();
  await open({ onType });
  expect(screen.getByText("Stoddle can't use the camera")).toBeTruthy();
  expect(screen.getByText('Open Settings')).toBeTruthy();
  await fireEvent.press(screen.getByText('Type it in'));
  expect(onType).toHaveBeenCalled();
});

test('Back leaves the scanner', async () => {
  await open();
  await take();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  await act(async () => jest.advanceTimersByTime(700));
  expect(usePageScan.getState().open).toBeNull();
});
