// SPDX-License-Identifier: AGPL-3.0-or-later
/** The opened book and its pages (1.2, F27). */
import React from 'react';
import { BackHandler } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { bookModel } from '../../src/domain/book3d';
import type { OwnPage } from '../../src/domain/bookPages';
import { copyPages } from '../../src/domain/copyPages';
import { InsideCopy } from '../../src/features/log/InsideCopy';
import { useBookPages } from '../../src/stores/bookPages';
import { photographPage } from '../../src/features/scan/openBookPhoto';
import { usePageScan } from '../../src/stores/pageScan';
import type { BookParts } from '../../src/ui/bookMesh';
import { paintPage } from '../../src/ui/bookPages';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock('../../src/ui/bookPages', () => ({
  paintPage: jest.fn(() => ({ makeShaderOptions: () => null })),
  paintBack: jest.fn(() => ({ makeShaderOptions: () => null })),
  pastOf: () => 0,
}));
jest.mock('../../src/features/log/OwnPageEditor', () => ({
  OwnPageEditor: ({ page, onDone }: any) => {
    const { Text } = require('react-native');
    return require('react').createElement(
      Text,
      { onPress: onDone },
      `Editing ${page.id}`,
    );
  },
}));

jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographPage: jest.fn(),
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
const own = (id: string, page: number, text = ''): OwnPage => ({
  id,
  bookId: 'b1',
  page,
  kind: 'written',
  text,
  marks: [],
  stuck: [],
  drawing: [],
  photo: null,
  createdAt: 1,
  updatedAt: 1,
});
/** The book with pages of the reader's own, which come and go as the store says. */
function Book() {
  const mine = useBookPages(state => state.pages.b1);
  const all = React.useMemo(
    () =>
      copyPages(
        { cameFrom: 'The market', condition: null },
        [{ name: 'Jonah', extras: { quotes } }],
        mine,
      ),
    [mine],
  );
  return (
    <InsideCopy
      seed="b1"
      pages={all}
      totalPages={300}
      readAt={5}
      parts={parts}
      from={{ x: 195, y: 200, turn: 28 }}
      onClosed={onClosed}
    />
  );
}

async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <Book />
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
  useBookPages.setState({ pages: {} });
  usePageScan.setState({ open: null });
  jest.mocked(paintPage).mockClear();
});
afterEach(() => jest.useRealTimers());

test('it opens on where the book came from, and Next turns to what a reader left', async () => {
  await open();
  expect(screen.getByText('Where it came from')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Page before' })).toBeDisabled();
  await press('Next page');
  expect(screen.getByText('Left by Jonah')).toBeTruthy();
  expect(screen.getByText('Page 1')).toBeTruthy();
  expect(
    screen.getByLabelText('Left by Jonah, Page 1. A quote: Quote 1'),
  ).toBeTruthy();
  await press('Page before');
  expect(screen.getByText('Where it came from')).toBeTruthy();
});

test('only the pages near the open one are painted', async () => {
  await open();
  expect(jest.mocked(paintPage).mock.calls.length).toBeLessThan(5);
  const painted = jest.mocked(paintPage).mock.calls.length;
  await press('Next page');
  expect(jest.mocked(paintPage).mock.calls.length).toBe(painted + 1);
});

test('the last page is empty, and there is no page after it', async () => {
  await open();
  for (let i = 1; i < pages.length; i++) await press('Next page');
  expect(screen.getByText('An empty page')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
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

const put = (...mine: OwnPage[]) =>
  act(async () => useBookPages.setState({ pages: { b1: mine } }));

test('a scanned page opens the book at it, and the book stays at its page when others come', async () => {
  await open();
  await press('Next page');
  expect(screen.getByText('Page 1')).toBeTruthy();
  await press('Add a page');
  await act(async () => {
    fireEvent.press(screen.getByText('Scan the text'));
  });
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  await waitFor(() =>
    expect(usePageScan.getState().open).toMatchObject({
      bookId: 'b1',
      what: 'page',
      page: 5,
    }),
  );
  const mine = own('mine', 8, 'Fear');
  await put(mine);
  // It isn't known yet as the one just added: the book stays where it was.
  expect(screen.getByText('Page 1')).toBeTruthy();
  await act(async () => usePageScan.getState().open!.toCopy!(mine));
  expect(screen.getByText('Your page')).toBeTruthy();
  expect(screen.getByText('Page 8')).toBeTruthy();
  await put(own('early', 2), mine);
  expect(screen.getByText('Page 8')).toBeTruthy();
});

test('only a page of your own can be edited or deleted', async () => {
  await open();
  await press('Next page');
  expect(screen.queryByText('Edit page')).toBeNull();
  expect(screen.queryByText('Delete')).toBeNull();
  await put(own('mine', 1));
  await press('Page before');
  expect(screen.getByText('Your page')).toBeTruthy();
  await press('Edit page');
  expect(screen.getByText('Editing mine')).toBeTruthy();
});

test('the page is painted again only once editing is done', async () => {
  await open();
  await put(own('mine', 1, 'Before'));
  await press('Next page');
  await press('Edit page');
  jest.mocked(paintPage).mockClear();
  await put({ ...own('mine', 1, 'After'), updatedAt: 2 });
  expect(paintPage).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(screen.getByText('Editing mine'));
  });
  expect(jest.mocked(paintPage).mock.calls.map(([p]) => p.text)).toEqual([
    'After',
  ]);
});

test('a draft says so, and its tick puts it in the book', async () => {
  const draft = { ...own('mine', 1, 'Half'), draft: true as const };
  const finish = jest.fn(async () =>
    useBookPages.setState({ pages: { b1: [own('mine', 1, 'Half')] } }),
  );
  useBookPages.setState({ finish });
  await open();
  await put(draft);
  await press('Next page');
  expect(screen.getByText('Page 1. Only on this phone')).toBeTruthy();
  expect(screen.getByLabelText(/^Draft\. Your page/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edit page' })).toBeTruthy();
  await press('Put in the book');
  expect(finish).toHaveBeenCalledWith(draft);
  expect(screen.getByText('Page 1')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Put in the book' })).toBeNull();
});

test('Delete takes the page out, and Undo opens the book at it again', async () => {
  const mine = own('mine', 1, 'Keep me');
  const remove = jest.fn(async () => useBookPages.setState({ pages: {} }));
  const putBack = jest.fn(async (page: OwnPage) =>
    useBookPages.setState({ pages: { b1: [page] } }),
  );
  useBookPages.setState({ remove, putBack });
  await open();
  await put(mine);
  await press('Next page');
  await press('Delete');
  expect(remove).toHaveBeenCalledWith(mine);
  expect(screen.getByText('Page deleted')).toBeTruthy();
  expect(screen.queryByText('Your page')).toBeNull();
  await press('Undo');
  expect(putBack).toHaveBeenCalledWith(mine);
  expect(screen.getByText('Your page')).toBeTruthy();
});

test('a blank page needs a number that is in the book', async () => {
  const added = jest.fn(async (_: string, page: { page: number }) => {
    const made = own('blank', page.page);
    useBookPages.setState({ pages: { b1: [made] } });
    return made;
  });
  useBookPages.setState({ add: added as any });
  await open();
  await press('Add a page');
  await act(async () => {
    fireEvent.press(screen.getByText('Blank page'));
  });
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  await fireEvent.changeText(screen.getByLabelText('Page'), '301');
  await press('Add');
  expect(added).not.toHaveBeenCalled();
  expect(screen.getByText('The page needs to be from 1 to 300.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Page'), '120');
  await press('Add');
  expect(added).toHaveBeenCalledWith('b1', {
    page: 120,
    kind: 'written',
    draft: true,
  });
  expect(screen.getByText('Editing blank')).toBeTruthy();
});

test('a photo of a page is taken first, then given its page', async () => {
  jest.mocked(photographPage).mockResolvedValueOnce('data:page');
  const add = jest.fn(async (_book: string, page: any) => {
    const made = { ...own('photo', page.page), ...page };
    useBookPages.setState({ pages: { b1: [made] } });
    return made;
  });
  const before = useBookPages.getState().add;
  useBookPages.setState({ add });
  await open();
  await press('Add a page');
  await press('Photo of a page');
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  await act(async () => {
    fireEvent.changeText(screen.getByLabelText('Page'), '7');
  });
  await press('Add');
  await act(async () => {});
  expect(add).toHaveBeenCalledWith('b1', {
    page: 7,
    kind: 'photo',
    photo: 'data:page',
  });
  expect(screen.getByText('Your photo of a page')).toBeTruthy();
  // It already has what it was taken for, so it isn't opened to be edited.
  expect(screen.queryByText('Editing photo')).toBeNull();
  useBookPages.setState({ add: before });
});

test('a page a friend left can be taken out and put back, never edited', async () => {
  const remove = jest.fn(async () => {});
  const putBack = jest.fn(async () => {});
  const real = useBookPages.getState();
  useBookPages.setState({
    pages: {
      b1: [{ ...own('hers', 1), leftBy: { name: 'Ana', loanId: 'L1' } }],
    },
    remove,
    putBack,
  });
  await open();
  await press('Next page');
  expect(screen.getByText('From Ana')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Edit page' })).toBeNull();
  await press('Take out of the book');
  expect(remove).toHaveBeenCalled();
  await press('Undo');
  expect(putBack).toHaveBeenCalled();
  useBookPages.setState({ remove: real.remove, putBack: real.putBack });
});

test('a swipe in from the left edge closes the book', async () => {
  await open();
  await swipeBack('inside-copy');
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  expect(onClosed).toHaveBeenCalledTimes(1);
});
