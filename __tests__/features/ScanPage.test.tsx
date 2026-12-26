// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { AppState } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { PageLine } from '../../src/domain/pageText';
import { ScanPageHost } from '../../src/features/scan/ScanPage';
import { photoPath, readPage } from '../../src/native/pageText';
import { useBookPages } from '../../src/stores/bookPages';
import { useLibrary } from '../../src/stores/library';
import { usePageScan } from '../../src/stores/pageScan';
import type { PageScanRequest } from '../../src/stores/pageScan';
import { useQuotes } from '../../src/stores/quotes';
import { useWords } from '../../src/stores/words';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/native/pageText', () => ({
  photoPath: jest.fn(),
  readPage: jest.fn(),
}));
jest.mock('../../src/ui/bookPhoto', () => ({
  openPhoto: jest.fn(() => ({ image: null, width: 900, height: 1200 })),
  findBook: jest.fn(() => null),
  straighten: jest.fn(() => 'data:image/jpeg;base64,FLAT'),
}));
jest.mock('../../src/features/scan/CornerStage', () => ({
  CornerStage: () => null,
}));
const mockPhoto = {
  saveToFileAsync: jest.fn(),
  getFileDataAsync: jest.fn(async () => new ArrayBuffer(8)),
  dispose: jest.fn(),
};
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
const addPage = jest.fn(async (bookId: string, page: object) => ({
  id: 'new',
  bookId,
  ...page,
}));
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
  addPage.mockClear();
  useBookPages.setState({ add: addPage } as any);
  useQuotes.setState({ add } as any);
  useWords.setState({ add: addWord, words: [], loaded: true } as any);
});
afterEach(() => jest.useRealTimers());

const TEXT =
  'The rain had stopped before the ferry left, and nobody on the quay looked up to see it go.';
const field = () => screen.getByLabelText('Page text');
/** Selects the words, as the phone's own handles do. */
async function select(words: string) {
  const start = field().props.value.indexOf(words);
  await fireEvent(field(), 'focus');
  await fireEvent(field(), 'selectionChange', {
    nativeEvent: { selection: { start, end: start + words.length } },
  });
}
/** The row over the keyboard comes after the dial, which has the same buttons behind it. */
const press = async (label: string) =>
  fireEvent.press(screen.getAllByText(label).pop()!);

test('a photo gives the page number, and its lines as one text to keep a quote from', async () => {
  await open();
  await take();
  expect(mockPhoto.saveToFileAsync).toHaveBeenCalledWith('/cache/page.jpg');
  expect(mockPhoto.dispose).toHaveBeenCalled();
  expect(screen.getByLabelText('Type the page, 57')).toBeTruthy();
  expect(screen.getByText('of 200')).toBeTruthy();
  expect(field().props.value).toBe(TEXT);
  expect(screen.queryByText('Keep quote')).toBeNull();
  await select('before the ferry left');
  expect(screen.queryByText('Keep word')).toBeNull();
  expect(add).not.toHaveBeenCalled();
  await press('Keep quote');
  expect(add).toHaveBeenCalledTimes(1);
  expect(add).toHaveBeenCalledWith(
    'b1',
    { text: 'before the ferry left', page: 57 },
    200,
  );
  expect(screen.getAllByText('Quote kept').length).toBeGreaterThan(0);
  // Nothing is selected any more, so it can't be kept twice.
  expect(screen.queryByText('Keep quote')).toBeNull();
});

test('the text is typed in as it is, and kept as typed', async () => {
  await open();
  await take();
  await fireEvent.changeText(field(), TEXT.replace('rain', 'snow'));
  await select('The snow had stopped');
  await press('Keep quote');
  expect(add).toHaveBeenCalledWith(
    'b1',
    { text: 'The snow had stopped', page: 57 },
    200,
  );
});

test('one word can be saved, once, without the marks round it', async () => {
  await open();
  await take();
  await select('left,');
  await press('Keep word');
  expect(addWord).toHaveBeenCalledTimes(1);
  expect(addWord).toHaveBeenCalledWith(
    'b1',
    { word: 'left', meaning: null, page: 57 },
    200,
  );
});

test('a quote that can’t be kept says why over the keyboard', async () => {
  add.mockResolvedValueOnce('QUOTE_TOO_LONG' as any);
  await open();
  await take();
  await select('The rain');
  await press('Keep quote');
  expect(screen.getByText(/too long for one/)).toBeTruthy();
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
  await select('The rain had stopped');
  await press('Keep quote');
  expect(add).toHaveBeenCalledWith(
    'b1',
    { text: 'The rain had stopped', page: null },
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

test('two pages: each has its own number and text, and keeps its changes', async () => {
  found(PAGE, [
    line('Nobody spoke on the way home at all', 0.1),
    line('and the lamps were lit by seven.', 0.15),
    { ...line('58', 0.9), x: 0.48, width: 0.04 },
  ]);
  await open();
  await take();
  await fireEvent.changeText(field(), 'Changed');
  await select('Changed');
  await fireEvent.press(screen.getByText('Right page'));
  // Nothing of the left page is still selected.
  expect(screen.queryByText('Keep quote')).toBeNull();
  expect(screen.getByLabelText('Type the page, 58')).toBeTruthy();
  expect(field().props.value).toMatch(/^Nobody spoke/);
  await fireEvent.press(screen.getByText('Left page'));
  expect(field().props.value).toBe('Changed');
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
  expect(screen.queryByLabelText('Page text')).toBeNull();
  expect(screen.getByLabelText('Take the photo')).toBeTruthy();
});

test('the last page: its number goes back with Use', async () => {
  const onNumber = jest.fn();
  await open({ what: 'total', onNumber });
  await take();
  expect(screen.queryByLabelText('Page text')).toBeNull();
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

test('the scanned text goes into your copy as a page, once, and scanning goes on', async () => {
  await open();
  await take();
  await press('Add to your copy');
  expect(screen.getByText('Add page 57 to your copy')).toBeTruthy();
  await press('As text');
  expect(addPage).toHaveBeenCalledTimes(1);
  expect(addPage).toHaveBeenCalledWith('b1', {
    page: 57,
    kind: 'printed',
    text: TEXT,
  });
  expect(screen.getByText('In your copy')).toBeTruthy();
  expect(usePageScan.getState().open).not.toBeNull();
  // Changed text is another page to add.
  await fireEvent.changeText(field(), 'The rain');
  expect(screen.getByText('Add to your copy')).toBeTruthy();
});

test('as a photo: its corners are checked first, and only the flat page is kept', async () => {
  await open();
  await take();
  await press('Add to your copy');
  await press('As a photo');
  expect(screen.getByText('Page corners')).toBeTruthy();
  expect(addPage).not.toHaveBeenCalled();
  await press('Add to your copy');
  await act(async () => jest.advanceTimersByTime(700));
  expect(addPage).toHaveBeenCalledWith('b1', {
    page: 57,
    kind: 'photo',
    photo: 'data:image/jpeg;base64,FLAT',
  });
});

test.each([
  ['with its number read', null, 57],
  ['without one, at the front until the reader says', NO_NUMBER, 0],
])(
  'from the copy, the words are a draft to finish there, %s',
  async (_, seen, at) => {
    if (seen) found(seen);
    const toCopy = jest.fn();
    await open({ toCopy });
    await take();
    await press('Add to your copy');
    await act(async () => jest.advanceTimersByTime(700));
    expect(addPage).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ page: at, kind: 'printed', draft: true }),
    );
    // It closes and says which page it was.
    expect(usePageScan.getState().open).toBeNull();
    expect(toCopy).toHaveBeenCalledWith(expect.objectContaining({ id: 'new' }));
  },
);

test('a page without its number asks for it before it goes into the copy', async () => {
  found(NO_NUMBER);
  await open();
  await take();
  await press('Add to your copy');
  expect(screen.getByText('Set the page number first.')).toBeTruthy();
  expect(screen.queryByText('As text')).toBeNull();
  expect(addPage).not.toHaveBeenCalled();
});

test('a borrowed book’s page can’t be added, and its photo is never held', async () => {
  useLibrary.setState({
    books: [{ id: 'b1', title: 'Ferry', totalPages: 200, owned: false } as any],
  });
  await open();
  await take();
  expect(field()).toBeTruthy();
  expect(screen.queryByText('Add to your copy')).toBeNull();
  expect(mockPhoto.getFileDataAsync).not.toHaveBeenCalled();
});

test('a swipe in from the left edge leaves the page corners, then the scanner', async () => {
  await open();
  await take();
  await press('Add to your copy');
  await press('As a photo');
  await swipeBack('page-photo');
  expect(screen.queryByText('Page corners')).toBeNull();
  expect(usePageScan.getState().open).not.toBeNull();
  await swipeBack('scan-page');
  await act(async () => jest.advanceTimersByTime(700));
  expect(usePageScan.getState().open).toBeNull();
});
