// SPDX-License-Identifier: AGPL-3.0-or-later
/** What is said once about sync (1.2): the question before the first Start sync, and the note. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  FindMeAsk,
  SYNC_NOTE_MS,
  SyncNoteHost,
} from '../../src/features/SyncAskHost';
import { beginSync } from '../../src/features/nearbyGate';
import { useHello } from '../../src/stores/hello';
import { useIdentity } from '../../src/stores/identity';
import { useSetupAgain } from '../../src/stores/setupAgain';
import { useSyncAsk } from '../../src/stores/syncAsk';
import { useSyncHealth } from '../../src/stores/syncHealth';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
let mockQuiet = true;
jest.mock('../../src/features/useQuiet', () => ({ useQuiet: () => mockQuiet }));

const order: string[] = [];
const noteHandled = jest.fn(async () => {
  useSyncAsk.setState({ noted: true });
});
beforeEach(() => {
  jest.useFakeTimers();
  order.length = 0;
  noteHandled.mockClear();
  mockQuiet = true;
  useSyncAsk.setState({ asking: false, hosts: [], noted: false, noteHandled });
  useHello.setState({
    visible: false,
    chosen: false,
    setVisible: async on => {
      order.push(`visible:${on}`);
      useHello.setState({ visible: on, chosen: true });
    },
  });
  useSyncHealth.setState({
    fix: async () => {
      order.push('start');
    },
  });
  useIdentity.setState({ sync: 'off' });
  useSetupAgain.setState({
    loaded: true,
    seen: 1,
    taking: null,
    invited: false,
  });
});
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const press = (name: string) =>
  act(async () =>
    fireEvent.press(
      // The room round the sheet has a label but is no button.
      name === 'Close'
        ? screen.getByLabelText(name)
        : screen.getByRole('button', { name }),
    ),
  );

test.each([
  ['Let them find me', true],
  ['Stay hidden', false],
  ['Close', false],
])('%s is saved before sync starts, and is asked once', async (button, on) => {
  await render(<FindMeAsk />);
  await act(async () => {
    beginSync().catch(() => {});
  });
  expect(screen.getByText('Let people nearby find you?')).toBeTruthy();
  expect(order).toEqual([]);
  await press(button);
  await wait(10);
  expect(order).toEqual([`visible:${on}`, 'start']);
  await act(() => beginSync());
  expect(useSyncAsk.getState().asking).toBe(false);
  expect(order).toEqual([`visible:${on}`, 'start', 'start']);
});

test('only the newest place draws the question, as over an open sheet', async () => {
  await render(
    <>
      <FindMeAsk />
      <FindMeAsk />
    </>,
  );
  await act(async () => {
    beginSync().catch(() => {});
  });
  expect(screen.getAllByText('Let people nearby find you?')).toHaveLength(1);
});

test('the note comes once, and Start sync goes on to the question', async () => {
  await render(
    <>
      <FindMeAsk />
      <SyncNoteHost wait={false} />
    </>,
  );
  expect(screen.queryByText('Sync waits for you now')).toBeNull();
  await wait(SYNC_NOTE_MS);
  expect(screen.getByText('Sync waits for you now')).toBeTruthy();
  expect(noteHandled).toHaveBeenCalledTimes(1);
  await press('Start sync');
  await wait(1100);
  expect(screen.queryByText('Sync waits for you now')).toBeNull();
  expect(screen.getByText('Let people nearby find you?')).toBeTruthy();
  expect(order).toEqual([]);
});

test('Not now starts nothing', async () => {
  await render(<SyncNoteHost wait={false} />);
  await wait(SYNC_NOTE_MS);
  await press('Not now');
  await wait(1100);
  expect(order).toEqual([]);
});

test.each([
  ['a new reader', () => useSyncAsk.setState({ noted: true })],
  ['one not read yet', () => useSyncAsk.setState({ noted: null })],
  ['the invitation still to come', () => useSetupAgain.setState({ seen: 0 })],
  [
    'the invitation in this launch',
    () => useSetupAgain.setState({ invited: true }),
  ],
  [
    'something else open',
    () => {
      mockQuiet = false;
    },
  ],
])('no note: %s', async (_, arrange) => {
  arrange();
  await render(<SyncNoteHost wait={false} />);
  await wait(SYNC_NOTE_MS * 2);
  expect(screen.queryByText('Sync waits for you now')).toBeNull();
  expect(noteHandled).not.toHaveBeenCalled();
});

test('someone who found Start sync by themselves is not told', async () => {
  useIdentity.setState({ sync: 'on' });
  await render(<SyncNoteHost wait={false} />);
  await wait(SYNC_NOTE_MS);
  expect(noteHandled).toHaveBeenCalled();
  expect(screen.queryByText('Sync waits for you now')).toBeNull();
});
