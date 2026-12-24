// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { kvGet, kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { CRASH_ASK_MS, CrashAsk } from '../../src/features/CrashAsk';
import { goTo } from '../../src/features/navigationRef';
import { KV_CRASH_REPORT, useCrashReport } from '../../src/stores/crashReport';
import { useLogPage } from '../../src/stores/logPage';
import { configureServices } from '../../src/stores/services';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { migratedMemoryDb } from '../../test-support/memoryDb';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/navigationRef', () => ({ goTo: jest.fn() }));

const QUESTION = 'Stoddle closed by itself last time';
let db: Db;

beforeEach(async () => {
  jest.clearAllMocks();
  db = await migratedMemoryDb();
  configureServices({ mesh: {} as never, db: Promise.resolve(db) });
  await kvSet(db, KV_CRASH_REPORT, 'the report');
  await useCrashReport.getState().load();
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({ ...NEW_MEMORY, loaded: true });
  useLogPage.setState({ open: null });
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const pass = (ms = CRASH_ASK_MS) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const press = (text: string) =>
  act(async () => {
    await fireEvent.press(screen.getByText(text));
  });

test('See Report opens the report, and the saved copy is already gone', async () => {
  await render(<CrashAsk wait={false} />);
  await pass();
  expect(screen.getByText(QUESTION)).toBeTruthy();
  expect(await kvGet(db, KV_CRASH_REPORT)).toBeNull();
  await press('See the report');
  expect(goTo).toHaveBeenCalledWith('Me', 'CrashReport');
  expect(useCrashReport.getState().report).toBe('the report');
});

test('Not Now forgets it, and it is not asked again', async () => {
  const view = await render(<CrashAsk wait={false} />);
  await pass();
  await press('Not now');
  expect(goTo).not.toHaveBeenCalled();
  expect(useCrashReport.getState().report).toBeNull();
  await act(() => useCrashReport.getState().load());
  await view.rerender(<CrashAsk wait={false} />);
  await pass(10_000);
  expect(screen.queryByText(QUESTION)).toBeNull();
});

test('nothing is asked when nothing crashed', async () => {
  useCrashReport.getState().forget();
  await render(<CrashAsk wait={false} />);
  await pass(10_000);
  expect(screen.queryByText(QUESTION)).toBeNull();
});

test('it waits for the launch, a walkthrough and Log reading', async () => {
  const view = await render(<CrashAsk wait />);
  await pass(10_000);
  expect(screen.queryByText(QUESTION)).toBeNull();

  // A walkthrough due at launch starts just after the wait ends.
  await view.rerender(<CrashAsk wait={false} />);
  await pass(100);
  await act(async () => useWalkthroughs.setState({ active: 'basics' }));
  await pass(10_000);
  expect(screen.queryByText(QUESTION)).toBeNull();

  await act(async () => {
    useWalkthroughs.setState({ active: null });
    useLogPage.setState({ open: { bookId: 'b1', at: 0 } as never });
  });
  await pass(10_000);
  expect(screen.queryByText(QUESTION)).toBeNull();

  await act(async () => useLogPage.setState({ open: null }));
  await pass();
  expect(screen.getByText(QUESTION)).toBeTruthy();
});
