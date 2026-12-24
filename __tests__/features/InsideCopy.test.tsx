// SPDX-License-Identifier: AGPL-3.0-or-later
/** The opened book and its pages (1.2, F27). */
import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { bookModel } from '../../src/domain/book3d';
import { copyPages } from '../../src/domain/copyPages';
import { InsideCopy } from '../../src/features/log/InsideCopy';
import type { BookParts } from '../../src/ui/bookMesh';
import { paintPage } from '../../src/ui/bookPages';

jest.mock('../../src/ui/bookPages', () => ({
  paintPage: jest.fn(() => ({ makeShaderOptions: () => null })),
  paintBack: jest.fn(() => ({ makeShaderOptions: () => null })),
}));

const parts = {
  model: bookModel({ pages: 300, condition: null, seed: 'b1' }),
} as unknown as BookParts;
const quotes = Array.from({ length: 12 }, (_, i) => ({
  text: `Quote ${i + 1}`,
  page: i + 1,
}));
const pages = copyPages({ cameFrom: 'The market', condition: null }, [
  { name: 'Jonah', extras: { quotes } },
]);
const onClosed = jest.fn();

async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <InsideCopy
          seed="b1"
          pages={pages}
          parts={parts}
          from={{ x: 195, y: 200, turn: 28 }}
          onClosed={onClosed}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  await act(async () => {});
}
const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });

beforeEach(() => {
  jest.useFakeTimers();
  onClosed.mockClear();
  jest.mocked(paintPage).mockClear();
});
afterEach(() => jest.useRealTimers());

test('it opens on where the book came from, and Next turns to what a reader left', async () => {
  await open();
  expect(screen.getByText('Where it came from')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Page Before' })).toBeDisabled();
  await press('Next Page');
  expect(screen.getByText('Left by Jonah')).toBeTruthy();
  expect(screen.getByText('Page 1')).toBeTruthy();
  expect(
    screen.getByLabelText('Left by Jonah, Page 1. A quote: Quote 1'),
  ).toBeTruthy();
  await press('Page Before');
  expect(screen.getByText('Where it came from')).toBeTruthy();
});

test('only the pages near the open one are painted', async () => {
  await open();
  expect(jest.mocked(paintPage).mock.calls.length).toBeLessThan(5);
  const painted = jest.mocked(paintPage).mock.calls.length;
  await press('Next Page');
  expect(jest.mocked(paintPage).mock.calls.length).toBe(painted + 1);
});

test('the last page is empty, and there is no page after it', async () => {
  await open();
  for (let i = 1; i < pages.length; i++) await press('Next Page');
  expect(screen.getByText('An empty page')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next Page' })).toBeDisabled();
});

test('Back closes the book, and so does Android’s', async () => {
  const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  const add = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_, handler) => {
      handlers.push(handler);
      return { remove: () => {} };
    });
  await open();
  await press('Back');
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  expect(onClosed).toHaveBeenCalledTimes(1);
  await screen.unmount();
  await open();
  expect(handlers[handlers.length - 1]!({} as any)).toBe(true);
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  expect(onClosed).toHaveBeenCalledTimes(2);
  add.mockRestore();
});
