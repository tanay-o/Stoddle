// SPDX-License-Identifier: AGPL-3.0-or-later
/** The other libraries, said once to a reader who chose Always allow (2026-12-30). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  LIBRARIES_NOTE_MS,
  LibrariesNoteHost,
} from '../../src/features/LibrariesNote';
import { goTo } from '../../src/features/navigationRef';
import { useAppearance } from '../../src/stores/appearance';
import {
  othersAllowed,
  useOtherLibraries,
} from '../../src/stores/otherLibraries';
import { useSetupAgain } from '../../src/stores/setupAgain';
import { useSyncAsk } from '../../src/stores/syncAsk';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/navigationRef', () => ({ goTo: jest.fn() }));
let mockQuiet = true;
jest.mock('../../src/features/useQuiet', () => ({ useQuiet: () => mockQuiet }));

beforeEach(() => {
  jest.useFakeTimers();
  mockQuiet = true;
  useAppearance.setState({ restored: true, internet: 'always' });
  useOtherLibraries.setState({
    told: false,
    tell: async () => useOtherLibraries.setState({ told: true }),
  });
  useSetupAgain.setState({
    loaded: true,
    seen: 1,
    taking: null,
    invited: false,
  });
  useSyncAsk.setState({ noted: true });
});
afterEach(() => jest.useRealTimers());

const show = async () => {
  await render(<LibrariesNoteHost wait={false} />);
  await act(async () => jest.advanceTimersByTimeAsync(LIBRARIES_NOTE_MS + 50));
};
const press = (name: string) =>
  act(async () => fireEvent.press(screen.getByRole('button', { name })));

test('it names them, and they are asked only once it is closed', async () => {
  await show();
  for (const name of [
    'Inventaire',
    'German National Library',
    'National Library of France',
  ])
    expect(screen.getByText(name)).toBeTruthy();
  expect(othersAllowed()).toBe(false);
  await press('All right');
  expect(othersAllowed()).toBe(true);
});

test('Open Settings goes to the setting', async () => {
  await show();
  await press('Open Settings');
  expect(goTo).toHaveBeenCalledWith('Me', 'Privacy');
});

test.each([
  ['asked each time', () => useAppearance.setState({ internet: 'ask' })],
  ['lookups off', () => useAppearance.setState({ internet: 'never' })],
  ['told already', () => useOtherLibraries.setState({ told: true })],
  [
    'the note about sync came first',
    () => useSyncAsk.setState({ noted: false }),
  ],
  ['something else is open', () => (mockQuiet = false)],
])('it stays away: %s', async (_, set) => {
  set();
  await show();
  expect(screen.queryByText('More libraries to ask')).toBeNull();
});

test('with lookups off, having been told changes nothing', () => {
  useOtherLibraries.setState({ told: true });
  useAppearance.setState({ internet: 'never' });
  expect(othersAllowed()).toBe(false);
});
