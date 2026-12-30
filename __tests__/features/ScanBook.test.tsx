// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setBookLookup } from '../../src/data/bookLookup';
import { LOOKUPS_OFF } from '../../src/features/lookupConsent';
import { useAppearance } from '../../src/stores/appearance';
import { useScanMist } from '../../src/stores/scanMist';
import type { BookLookup } from '../../src/data/bookLookup';
import {
  LOOKUP_CONSENT,
  ScanBookScreen,
} from '../../src/features/log/ScanBookScreen';

let show: (frame: object) => void = () => {};
/** What the camera reads, twice: one read is not enough. */
const scan = (code: string) => {
  const frame = { codes: [code], sharpness: null, brightness: null };
  show(frame);
  show(frame);
};

const mockPhotograph = jest.fn();
const mockRead = jest.fn();
jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographCover: (...args: unknown[]) => mockPhotograph(...args),
}));
jest.mock('../../src/features/scan/coverText', () => ({
  readCover: (image: string) => mockRead(image),
}));
jest.mock('../../src/features/scan/qrOutput', () => ({
  useQrOutput: (onFrame: (frame: object) => void) => {
    show = onFrame;
    return {};
  },
}));
jest.mock('react-native-vision-camera', () => ({
  Camera: (props: object) =>
    require('react').createElement('View', { testID: 'camera', ...props }),
  useCameraDevice: () => ({ id: 'back', hasTorch: true }),
  useCameraPermission: () => ({
    hasPermission: true,
    canRequestPermission: true,
    requestPermission: jest.fn(),
  }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
  // The push ends at once, so the camera starts.
  useNavigation: () => ({
    addListener: (_: string, handler: (e: unknown) => void) => {
      handler({ data: { closing: false } });
      return () => {};
    },
  }),
}));

const DUNE = '9780441172719';
const replace = jest.fn();
let lookup: { online: jest.Mock; find: jest.Mock };

async function scanCode(code: string, params?: object) {
  await render(
    <ScanBookScreen
      navigation={{ replace, setOptions: jest.fn() } as any}
      route={{ params } as any}
    />,
  );
  await act(async () => scan(code));
}

const setInternet = jest.fn(async () => {});

beforeEach(() => {
  jest.clearAllMocks();
  useAppearance.setState({ internet: 'ask', setInternet });
  lookup = {
    online: jest.fn(async () => true),
    find: jest.fn(async () => ({
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 896,
    })),
  };
  setBookLookup(lookup as unknown as BookLookup);
});

test('a barcode that is not a book is ignored, then named, and nothing is sent', async () => {
  jest.useFakeTimers();
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  const tin = { codes: ['4006381333931'], sharpness: 500, brightness: 0.5 };
  await act(async () => show(tin));
  expect(screen.getByText('Point at the barcode on the back')).toBeTruthy();
  for (let i = 0; i < 4; i++)
    await act(async () => {
      jest.advanceTimersByTime(500);
      show(tin);
    });
  expect(screen.getByText("That barcode isn't a book's ISBN.")).toBeTruthy();
  expect(useScanMist.getState().mist?.tone).toBe('alarm');
  expect(lookup.online).not.toHaveBeenCalled();
  expect(lookup.find).not.toHaveBeenCalled();
  jest.useRealTimers();
});

test('one read is not enough, and the ISBN is found next to other barcodes', async () => {
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  const back = {
    codes: ['4006381333931', DUNE],
    sharpness: null,
    brightness: null,
  };
  await act(async () => show(back));
  expect(screen.queryByText(LOOKUP_CONSENT.message)).toBeNull();
  await act(async () => show(back));
  expect(screen.getByText(LOOKUP_CONSENT.message)).toBeTruthy();
});

test('nothing read for four seconds: it says what to try, in amber', async () => {
  jest.useFakeTimers();
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  expect(useScanMist.getState().mist?.tone).toBe('normal');
  await act(async () => jest.advanceTimersByTime(4500));
  expect(
    screen.getByText("Can't read it yet. Move back a little."),
  ).toBeTruthy();
  expect(useScanMist.getState().mist?.tone).toBe('struggle');
  jest.useRealTimers();
});

test('too dark: it offers the light, which the button turns on', async () => {
  jest.useFakeTimers();
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  const dark = { codes: [], sharpness: 1, brightness: 0.02 };
  for (let i = 0; i < 4; i++)
    await act(async () => {
      jest.advanceTimersByTime(500);
      show(dark);
    });
  expect(screen.getByText("It's dark here. Turn on the light.")).toBeTruthy();
  await act(() => fireEvent.press(screen.getByLabelText('Turn on the light')));
  expect(screen.getByTestId('camera').props.torchMode).toBe('on');
  jest.useRealTimers();
});

test('the mist goes back to usual when the scanner leaves', async () => {
  const { unmount } = await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  expect(useScanMist.getState().mist).not.toBeNull();
  await unmount();
  expect(useScanMist.getState().mist).toBeNull();
});

test('before anything is read, Type it in opens an empty form', async () => {
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  await act(() => fireEvent.press(screen.getByText('Type it in')));
  expect(replace).toHaveBeenCalledWith('AddBook', {});
});

test('online: it asks first, and only sends the ISBN once you agree', async () => {
  await scanCode(DUNE);
  expect(screen.getByText(LOOKUP_CONSENT.message)).toBeTruthy();
  expect(lookup.find).not.toHaveBeenCalled();
  await act(() => fireEvent.press(screen.getByText('Allow once')));
  expect(lookup.find).toHaveBeenCalledWith(DUNE);
  expect(replace).toHaveBeenCalledWith('ScannedBook', {
    isbn: DUNE,
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 896,
    lookedUp: true,
  });
});

test('a book found without its author still opens the form, with the shelf used last', async () => {
  lookup.find.mockResolvedValue({ title: 'Dune', totalPages: null } as any);
  await scanCode(DUNE, { lastShelf: 'want' });
  await act(() => fireEvent.press(screen.getByText('Allow once')));
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    title: 'Dune',
    lastShelf: 'want',
    lookedUp: true,
    note: 'Filled in from Open Library. Have a look before you add it.',
  });
});

test('online: the cover the lookup found goes with the book', async () => {
  lookup.find.mockResolvedValue({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 896,
    coverId: 15110282,
    cover: 'data:image/jpeg;base64,/9j/AAAA',
  });
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText('Allow once')));
  expect(replace).toHaveBeenCalledWith(
    'ScannedBook',
    expect.objectContaining({ cover: 'data:image/jpeg;base64,/9j/AAAA' }),
  );
});

test('online: saying no fills in nothing and sends nothing', async () => {
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText("Don't allow")));
  expect(lookup.find).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: 'You can fill in the details yourself.',
  });
});

test('offline: it says so, and Type it in keeps the ISBN', async () => {
  lookup.online.mockResolvedValue(false);
  await scanCode(DUNE);
  expect(lookup.find).not.toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
  expect(useScanMist.getState().mist?.tone).toBe('alarm');
  await act(() => fireEvent.press(screen.getByText('Type it in')));
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: "You're offline. You can fill in the details yourself.",
  });
});

test('back online, Try again asks before anything is sent', async () => {
  lookup.online.mockResolvedValueOnce(false);
  await scanCode(DUNE);
  await act(async () => fireEvent.press(screen.getByText('Try again')));
  expect(screen.getByText(LOOKUP_CONSENT.message)).toBeTruthy();
  expect(lookup.find).not.toHaveBeenCalled();
});

test('a failed lookup can be tried again without asking twice', async () => {
  lookup.find.mockRejectedValueOnce(new Error('Open Library answered 503'));
  await scanCode(DUNE);
  await act(async () => fireEvent.press(screen.getByText('Allow once')));
  await act(async () => fireEvent.press(screen.getByText('Try again')));
  expect(lookup.find).toHaveBeenCalledTimes(2);
  expect(replace).toHaveBeenCalledWith(
    'ScannedBook',
    expect.objectContaining({ title: 'Dune' }),
  );
});

const COVER = 'data:image/jpeg;base64,/9j/FRONT';
const line = (text: string, y: number, height: number) => ({
  text,
  x: 0.1,
  y,
  width: 0.8,
  height,
  confidence: 1,
});
/** A barcode nobody knows, then its front cover photographed. */
async function scanCover() {
  lookup.find.mockResolvedValue(null as any);
  mockPhotograph.mockResolvedValue(COVER);
  await scanCode(DUNE);
  await act(async () => fireEvent.press(screen.getByText('Allow once')));
  await act(async () =>
    fireEvent.press(screen.getByText('Scan the front cover')),
  );
}

describe('a barcode Open Library does not know (2026-12-30)', () => {
  test("the front cover's words fill in the title and author, and its photo is the cover", async () => {
    mockRead.mockResolvedValue([
      line('FRANK HERBERT', 0.9, 0.05),
      line('DUNE', 0.2, 0.25),
    ]);
    await scanCover();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.getByLabelText('Title').props.value).toBe('Dune');
    expect(screen.getByLabelText('Author').props.value).toBe('Frank Herbert');
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('Pages'), '604'),
    );
    await act(() => fireEvent.press(screen.getByText('Next')));
    expect(replace).toHaveBeenCalledWith('ScannedBook', {
      isbn: DUNE,
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 604,
      cover: COVER,
      front: COVER,
    });
    expect(lookup.find).toHaveBeenCalledTimes(1);
  });

  test('tapping words on the cover puts them right, for the field chosen', async () => {
    mockRead.mockResolvedValue([
      line('Salman Rushdie', 0.1, 0.25),
      line("Midnight's Children", 0.7, 0.15),
    ]);
    await scanCover();
    const tap = (words: string) =>
      act(() => fireEvent.press(screen.getByLabelText(`Use “${words}”`)));
    await tap('Salman Rushdie');
    await tap("Midnight's Children");
    expect(screen.getByLabelText('Title').props.value).toBe(
      "Midnight's Children",
    );
    await act(() => fireEvent(screen.getByLabelText('Author'), 'focus'));
    await tap('Salman Rushdie');
    expect(screen.getByLabelText('Author').props.value).toBe('Salman Rushdie');
  });

  test('a cover that cannot be read keeps the photo and asks for the title', async () => {
    mockRead.mockResolvedValue(null);
    await scanCover();
    expect(
      screen.getByText(
        "Stoddle couldn't read this cover. Type the title in, and the photo stays as its cover.",
      ),
    ).toBeTruthy();
    await act(() => fireEvent.press(screen.getByText('Next')));
    expect(replace).not.toHaveBeenCalled();
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('Title'), 'Granta 40'),
    );
    await act(() => fireEvent.press(screen.getByText('Next')));
    // No author is needed.
    expect(replace).toHaveBeenCalledWith(
      'ScannedBook',
      expect.objectContaining({ title: 'Granta 40', author: '', cover: COVER }),
    );
  });

  test('leaving the camera without a photo stays on the question', async () => {
    lookup.find.mockResolvedValue(null as any);
    mockPhotograph.mockResolvedValue(null);
    await scanCode(DUNE);
    await act(async () => fireEvent.press(screen.getByText('Allow once')));
    await act(async () =>
      fireEvent.press(screen.getByText('Scan the front cover')),
    );
    expect(screen.getByText('Type it in')).toBeTruthy();
  });

  test('offline, the cover can be scanned too, and nothing is sent', async () => {
    lookup.online.mockResolvedValue(false);
    mockPhotograph.mockResolvedValue(COVER);
    mockRead.mockResolvedValue([line('Dune', 0.2, 0.25)]);
    await scanCode(DUNE);
    expect(screen.getByText('Try again')).toBeTruthy();
    await act(async () =>
      fireEvent.press(screen.getByText('Scan the front cover')),
    );
    expect(screen.getByLabelText('Title').props.value).toBe('Dune');
    expect(lookup.find).not.toHaveBeenCalled();
  });
});

test('a book Open Library does not know says so before the form', async () => {
  lookup.find.mockResolvedValue(null as any);
  await scanCode(DUNE);
  await act(async () => fireEvent.press(screen.getByText('Allow once')));
  expect(screen.getByText("Open Library doesn't know this book.")).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Type it in')));
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: "Open Library doesn't know this book. You can fill in the details yourself.",
  });
});

test('typing it in while it looks stops waiting for the answer', async () => {
  let answer: (found: object) => void = () => {};
  lookup.find.mockReturnValue(
    new Promise(resolve => {
      answer = resolve;
    }) as any,
  );
  await scanCode(DUNE);
  await act(async () => fireEvent.press(screen.getByText('Allow once')));
  expect(screen.getByText('Finding your book…')).toBeTruthy();
  expect(useScanMist.getState().mist?.tone).toBe('seeking');
  await act(() => fireEvent.press(screen.getByText('Type it in')));
  expect(replace).toHaveBeenCalledTimes(1);
  await act(async () => answer({ title: 'Dune' }));
  expect(replace).toHaveBeenCalledTimes(1);
});

test('an unreachable Open Library leaves the form for you', async () => {
  lookup.find.mockRejectedValue(new Error('Open Library answered 503'));
  await scanCode(DUNE);
  await act(async () => fireEvent.press(screen.getByText('Allow once')));
  await act(() => fireEvent.press(screen.getByText('Type it in')));
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: "Open Library isn't answering right now. You can fill in the details yourself.",
  });
});

test('a lookup that took too long says so', async () => {
  lookup.find.mockRejectedValue(
    Object.assign(new Error('Aborted'), { kind: 'timeout' }),
  );
  await scanCode(DUNE);
  await act(async () => fireEvent.press(screen.getByText('Allow once')));
  await act(() => fireEvent.press(screen.getByText('Type it in')));
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: 'Open Library took too long to answer. You can fill in the details yourself.',
  });
});

test('Always Allow looks it up and stops asking', async () => {
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText('Always allow')));
  expect(setInternet).toHaveBeenCalledWith('always');
  expect(lookup.find).toHaveBeenCalledWith(DUNE);
});

test('with lookups always allowed, it looks the ISBN up without asking', async () => {
  useAppearance.setState({ internet: 'always' });
  await scanCode(DUNE);
  expect(screen.queryByText(LOOKUP_CONSENT.message)).toBeNull();
  expect(lookup.find).toHaveBeenCalledWith(DUNE);
  expect(replace).toHaveBeenCalledWith(
    'ScannedBook',
    expect.objectContaining({ title: 'Dune' }),
  );
});

test('with lookups off, nothing is sent and it does not even check the network', async () => {
  useAppearance.setState({ internet: 'never' });
  await scanCode(DUNE);
  expect(lookup.online).not.toHaveBeenCalled();
  expect(lookup.find).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: LOOKUPS_OFF,
  });
});

test('it shows a small camera card, focused by a tap', async () => {
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  expect(screen.getByTestId('scan-card')).toBeTruthy();
  const { isActive, enableNativeTapToFocusGesture } =
    screen.getByTestId('camera').props;
  expect(isActive).toBe(true);
  expect(enableNativeTapToFocusGesture).toBe(true);
});

test('once read, a book shape with the ISBN takes the camera’s place', async () => {
  await scanCode(DUNE);
  expect(screen.getByText(LOOKUP_CONSENT.message)).toBeTruthy();
  expect(screen.queryByTestId('camera')).toBeNull();
  expect(screen.getByTestId('scan-book-shape')).toBeTruthy();
  expect(screen.getAllByText(/978-0-441-17271-9/).length).toBeGreaterThan(0);
});
