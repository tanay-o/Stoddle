// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { LibraryBook } from '../../src/domain/library';
import { useMissingCovers } from '../../src/features/log/useMissingCovers';
import { useAppearance } from '../../src/stores/appearance';
import { clearCoverTries, useLibrary } from '../../src/stores/library';

const book = { id: 'b1', title: 'Middlemarch', pick: false } as LibraryBook;
const fetchMissingCovers = jest.fn(async () => ({ fetched: 1, missing: 0 }));
let online = true;

beforeEach(() => {
  clearCoverTries();
  fetchMissingCovers.mockClear();
  online = true;
  setBookLookup({ online: async () => online } as unknown as BookLookup);
  useLibrary.setState({ books: [book], covers: {}, fetchMissingCovers });
  useAppearance.setState({ internet: 'always', setInternet: jest.fn() });
});

afterEach(() => jest.restoreAllMocks());

async function mount() {
  const hook = await renderHook(() => useMissingCovers());
  await act(async () => {
    await new Promise<void>(r => setImmediate(r));
  });
  return hook;
}

test('with Always Allow, covers are fetched with no question', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  await mount();
  expect(alert).not.toHaveBeenCalled();
  expect(fetchMissingCovers).toHaveBeenCalledTimes(1);
});

test('with Ask Each Time, covers are fetched with no question too (2026-12-05)', async () => {
  useAppearance.setState({ internet: 'ask' });
  const alert = jest.spyOn(Alert, 'alert');
  await mount();
  expect(alert).not.toHaveBeenCalled();
  expect(fetchMissingCovers).toHaveBeenCalledTimes(1);
});

test('opening Shelf again asks again (2026-12-05)', async () => {
  const hook = await renderHook(
    ({ focused }: { focused: boolean }) => useMissingCovers(focused),
    { initialProps: { focused: true } },
  );
  await act(async () => {
    await new Promise<void>(r => setImmediate(r));
  });
  await hook.rerender({ focused: false });
  await hook.rerender({ focused: true });
  await act(async () => {
    await new Promise<void>(r => setImmediate(r));
  });
  expect(fetchMissingCovers).toHaveBeenCalledTimes(2);
});

test('with Never, or offline, or every book covered, nothing is asked or sent', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  useAppearance.setState({ internet: 'never' });
  await mount();
  useAppearance.setState({ internet: 'ask' });
  online = false;
  await mount();
  online = true;
  useLibrary.setState({ covers: { b1: 'data:image/jpeg;base64,A' } });
  await mount();
  expect(alert).not.toHaveBeenCalled();
  expect(fetchMissingCovers).not.toHaveBeenCalled();
});
