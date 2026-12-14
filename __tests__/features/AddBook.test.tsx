// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { AddBookScreen } from '../../src/features/log/AddBookScreen';
import { SEARCH_CONSENT } from '../../src/features/lookupConsent';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';

jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = jest.requireActual('react-native');
  return { KeyboardAwareScrollView: ScrollView };
});

const COVER = 'data:image/jpeg;base64,/9j/AAAA';
const popTo = jest.fn();
const navigate = jest.fn();
const addBook = jest.fn(async () => ({ ok: true as const, id: 'b1' }));
const setInternet = jest.fn(async () => {});
const fetchDetails = jest.fn(async () => true);
let lookup: {
  online: jest.Mock;
  find: jest.Mock;
  search: jest.Mock;
  cover: jest.Mock;
};
let alert: jest.SpyInstance;

async function renderAdd(params?: object) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <AddBookScreen
        navigation={{ popTo, navigate, replace: jest.fn() } as any}
        route={{ params } as any}
      />
    </SafeAreaProvider>,
  );
}

/** Presses the named button of the Alert the screen just showed. */
async function answer(button: string) {
  const buttons = alert.mock.calls.at(-1)[2] as {
    text: string;
    onPress?: () => void;
  }[];
  await act(async () => buttons.find(b => b.text === button)?.onPress?.());
}

async function typeTitleAndFind() {
  await act(() => fireEvent.changeText(screen.getByLabelText('Title'), 'dune'));
  await press('Find online');
}

/** Presses without waiting for the handler, which may be waiting on an Alert. */
async function press(text: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAppearance.setState({ internet: 'ask', setInternet });
  useLibrary.setState({ addBook, fetchDetails });
  lookup = {
    online: jest.fn(async () => true),
    find: jest.fn(),
    search: jest.fn(async () => [
      { title: 'Dune', author: 'Frank Herbert', totalPages: 604, coverId: 7 },
      {
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: null,
        coverId: null,
      },
    ]),
    cover: jest.fn(async () => COVER),
  };
  setBookLookup(lookup as unknown as BookLookup);
});

test('Find online asks first and sends nothing until you agree', async () => {
  await renderAdd();
  await typeTitleAndFind();
  expect(alert.mock.calls[0][1]).toBe(SEARCH_CONSENT.message);
  expect(alert.mock.calls[0][0]).toBe(SEARCH_CONSENT.title);
  expect(lookup.search).not.toHaveBeenCalled();
  await answer("Don't Allow");
  expect(lookup.search).not.toHaveBeenCalled();
});

test('picking a result fills the book and its cover, and adds it without an ISBN', async () => {
  await renderAdd();
  await typeTitleAndFind();
  await answer('Allow Once');
  expect(lookup.search).toHaveBeenCalledWith('dune', '');
  await act(() =>
    fireEvent.press(screen.getByText('Dune · Frank Herbert · 604 pages')),
  );
  expect(lookup.cover).toHaveBeenCalledWith(7);
  expect(screen.getByLabelText('Title').props.value).toBe('Dune');
  expect(screen.getByLabelText('Author').props.value).toBe('Frank Herbert');
  expect(screen.getByLabelText('Total pages').props.value).toBe('604');
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(addBook).toHaveBeenCalledWith({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
    cover: COVER,
  });
  // The pick was the lookup you agreed to: its details and editions come with it.
  expect(fetchDetails).toHaveBeenCalledWith('b1');
});

test('a scanned book filled in from Open Library fetches its details and editions once added', async () => {
  await renderAdd({
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
    lookedUp: true,
  });
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(fetchDetails).toHaveBeenCalledWith('b1');
});

test('a scanned book opens straight on its free unlock', async () => {
  await renderAdd({
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
  });
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(popTo).toHaveBeenCalledWith('LogHome');
  expect(navigate).toHaveBeenCalledWith('Book', { id: 'b1', unlock: true });
});

test('a book typed in by hand sends nothing once added', async () => {
  await renderAdd();
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Title'), 'Notes'),
  );
  await act(() => fireEvent.changeText(screen.getByLabelText('Author'), 'Me'));
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Total pages'), '10'),
  );
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(addBook).toHaveBeenCalled();
  expect(fetchDetails).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

test('Always Allow searches and stops asking', async () => {
  await renderAdd();
  await typeTitleAndFind();
  await answer('Always Allow');
  expect(setInternet).toHaveBeenCalledWith('always');
  expect(lookup.search).toHaveBeenCalled();
});

test('with lookups always allowed it searches without asking; offline it says so', async () => {
  useAppearance.setState({ internet: 'always' });
  await renderAdd();
  await typeTitleAndFind();
  expect(alert).not.toHaveBeenCalled();
  expect(lookup.search).toHaveBeenCalled();

  lookup.online.mockResolvedValue(false);
  lookup.search.mockClear();
  await press('Find online');
  expect(lookup.search).not.toHaveBeenCalled();
  expect(
    screen.getByText("You're offline, so fill in the details yourself."),
  ).toBeTruthy();
});

test('Find online is not offered with lookups off, or for a scanned book', async () => {
  useAppearance.setState({ internet: 'never' });
  await renderAdd();
  expect(screen.queryByText('Find online')).toBeNull();

  useAppearance.setState({ internet: 'ask' });
  await renderAdd({ isbn: '9780441172719' });
  expect(screen.queryByText('Find online')).toBeNull();
});
