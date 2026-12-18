// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setBookLookup } from '../../src/data/bookLookup';
import { LOOKUPS_OFF } from '../../src/features/lookupConsent';
import { useAppearance } from '../../src/stores/appearance';
import type { BookLookup } from '../../src/data/bookLookup';
import {
  LOOKUP_CONSENT,
  ScanBookScreen,
} from '../../src/features/log/ScanBookScreen';

let scan: (code: string | undefined) => void = () => {};

jest.mock('../../src/features/scan/qrOutput', () => ({
  useQrOutput: (onFrame: (frame: object) => void) => {
    scan = code =>
      onFrame({
        codes: code === undefined ? [] : [code],
        sharpness: null,
        brightness: null,
      });
    return {};
  },
}));
jest.mock('react-native-vision-camera', () => ({
  Camera: ({ isActive }: { isActive: boolean }) =>
    require('react').createElement('View', { testID: 'camera', isActive }),
  useCameraDevice: () => ({ id: 'back' }),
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

async function scanCode(code: string) {
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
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

test('a barcode that is not a book is refused and nothing is sent', async () => {
  await scanCode('4006381333931');
  expect(screen.getByText("That barcode isn't a book's ISBN.")).toBeTruthy();
  expect(lookup.online).not.toHaveBeenCalled();
  expect(lookup.find).not.toHaveBeenCalled();
});

test('online: it asks first, and only sends the ISBN once you agree', async () => {
  await scanCode(DUNE);
  expect(screen.getByText(LOOKUP_CONSENT.message)).toBeTruthy();
  expect(lookup.find).not.toHaveBeenCalled();
  await act(() => fireEvent.press(screen.getByText('Allow Once')));
  expect(lookup.find).toHaveBeenCalledWith(DUNE);
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 896,
    lookedUp: true,
    note: 'Filled in from Open Library. Check the details before you add it.',
  });
});

test('online: the cover the lookup found goes into the form', async () => {
  lookup.find.mockResolvedValue({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 896,
    coverId: 15110282,
    cover: 'data:image/jpeg;base64,/9j/AAAA',
  });
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText('Allow Once')));
  expect(replace).toHaveBeenCalledWith(
    'AddBook',
    expect.objectContaining({ cover: 'data:image/jpeg;base64,/9j/AAAA' }),
  );
});

test('online: saying no fills in nothing and sends nothing', async () => {
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText("Don't Allow")));
  expect(lookup.find).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: 'Fill in the details yourself.',
  });
});

test('offline: straight to the form, with the ISBN locked in', async () => {
  lookup.online.mockResolvedValue(false);
  await scanCode(DUNE);
  expect(lookup.find).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: "You're offline, so fill in the details yourself.",
  });
});

test('an unreachable Open Library leaves the form for you', async () => {
  lookup.find.mockRejectedValue(new Error('Open Library answered 503'));
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText('Allow Once')));
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: "Open Library isn't answering right now. Fill in the details yourself.",
  });
});

test('a lookup that took too long says so', async () => {
  lookup.find.mockRejectedValue(
    Object.assign(new Error('Aborted'), { kind: 'timeout' }),
  );
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText('Allow Once')));
  expect(replace).toHaveBeenCalledWith('AddBook', {
    isbn: DUNE,
    note: 'Open Library took too long to answer. Fill in the details yourself.',
  });
});

test('Always Allow looks it up and stops asking', async () => {
  await scanCode(DUNE);
  await act(() => fireEvent.press(screen.getByText('Always Allow')));
  expect(setInternet).toHaveBeenCalledWith('always');
  expect(lookup.find).toHaveBeenCalledWith(DUNE);
});

test('with lookups always allowed, it looks the ISBN up without asking', async () => {
  useAppearance.setState({ internet: 'always' });
  await scanCode(DUNE);
  expect(screen.queryByText(LOOKUP_CONSENT.message)).toBeNull();
  expect(lookup.find).toHaveBeenCalledWith(DUNE);
  expect(replace).toHaveBeenCalledWith(
    'AddBook',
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

test('only the camera card shows: no painting behind it', async () => {
  await render(
    <ScanBookScreen navigation={{ replace } as any} route={{} as any} />,
  );
  expect(screen.getByTestId('scan-card')).toBeTruthy();
  expect(screen.queryByTestId('scan-painting')).toBeNull();
  expect(screen.getByTestId('scan-dark').props.style).toBeTruthy();
});

test('a barcode that is found keeps the camera running under the dark layer', async () => {
  await scanCode(DUNE);
  // The consent question is showing, so the code was found and acted on.
  expect(screen.getByText(LOOKUP_CONSENT.message)).toBeTruthy();
  expect(screen.getByTestId('scan-dark')).toBeTruthy();
  expect(screen.getByTestId('camera').props.isActive).toBe(true);
});
