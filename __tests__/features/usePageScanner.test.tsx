// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  ScanPageRow,
  usePageScanner,
} from '../../src/features/scan/usePageScanner';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';
import { usePageScan } from '../../src/stores/pageScan';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const setOwned = jest.fn(async () => {});

function Opener() {
  const { scan, sheet } = usePageScanner();
  return (
    <>
      <ScanPageRow
        onPress={() => scan({ bookId: 'b1', what: 'page', page: 1 })}
      />
      {sheet}
    </>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  usePageScan.setState({ open: null });
  useLoans.setState({ loans: [] });
});
const withBook = (owned: boolean) =>
  useLibrary.setState({ books: [{ id: 'b1', owned } as any], setOwned } as any);

test('a book you own opens the scanner at once', async () => {
  withBook(true);
  await render(<Opener />);
  await fireEvent.press(screen.getByText('Scan a page'));
  expect(usePageScan.getState().open?.bookId).toBe('b1');
});

test('so does one you are borrowing', async () => {
  withBook(false);
  useLoans.setState({
    loans: [{ bookId: 'b1', role: 'borrower', state: 'active' } as any],
  });
  await render(<Opener />);
  await fireEvent.press(screen.getByText('Scan a page'));
  expect(usePageScan.getState().open).not.toBeNull();
});

test('any other asks first, and Cancel changes nothing', async () => {
  withBook(false);
  await render(<Opener />);
  await fireEvent.press(screen.getByText('Scan a page'));
  expect(screen.getByText('Do you have this book?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(setOwned).not.toHaveBeenCalled();
  expect(usePageScan.getState().open).toBeNull();
  await fireEvent.press(screen.getByText('Scan a page'));
  await fireEvent.press(screen.getByText('Mark as owned'));
  await waitFor(() => expect(usePageScan.getState().open).not.toBeNull());
  expect(setOwned).toHaveBeenCalledWith('b1', true);
});
