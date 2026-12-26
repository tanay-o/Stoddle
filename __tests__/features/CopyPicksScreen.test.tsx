// SPDX-License-Identifier: AGPL-3.0-or-later
/** Picking quotes and words as pages of your copy (1.2), in the real database. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { listPicks } from '../../src/data/bookPicks';
import { listQuotes } from '../../src/data/quotes';
import type { Db } from '../../src/data/schema';
import { CopyPicksScreen } from '../../src/features/log/CopyPicksScreen';
import { useBookPicks } from '../../src/stores/bookPicks';
import { useLoans } from '../../src/stores/loans';
import { useQuotes } from '../../src/stores/quotes';
import { configureServices } from '../../src/stores/services';
import { useWords } from '../../src/stores/words';
import { migratedMemoryDb } from '../../test-support/memoryDb';
import { swipeBack } from '../../test-support/swipeBack';

let db: Db;
beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({ db: Promise.resolve(db) } as any);
  useQuotes.setState({ quotes: [], drafts: [], loaded: true });
  useWords.setState({ words: [], loaded: true });
  useBookPicks.setState({ picks: [], loaded: false });
  await useQuotes.getState().add('b1', { text: 'Mine', page: 19 } as any, 300);
  useLoans.setState({
    loans: [
      {
        id: 'l1',
        bookId: 'b1',
        role: 'lender',
        peer: { name: 'Jonah' },
        extras: { quotes: [{ text: 'His', page: 8 }] },
      },
    ] as any,
  });
});

const goBack = jest.fn();
const open = async (what: 'quotes' | 'words') => {
  await render(
    <CopyPicksScreen
      navigation={{ goBack } as any}
      route={{ params: { id: 'b1', what } } as any}
    />,
  );
  await act(async () => {});
};

test('a tick puts a quote in the book, and taking it out keeps the quote', async () => {
  await open('quotes');
  const row = () => screen.getByRole('checkbox', { name: '“Mine”, Page 19' });
  expect(row()).not.toBeChecked();
  await act(async () => {
    fireEvent.press(row());
  });
  expect(row()).toBeChecked();
  expect(await listPicks(db)).toHaveLength(1);
  await act(async () => {
    fireEvent.press(row());
  });
  expect(row()).not.toBeChecked();
  expect(await listPicks(db)).toEqual([]);
  expect(await listQuotes(db)).toHaveLength(1);
});

test('what a friend left is in the book until its tick is taken away', async () => {
  const keepLeft = jest.fn(async () => {});
  useLoans.setState({ keepLeft });
  await open('quotes');
  expect(screen.getByText('Left by Jonah')).toBeTruthy();
  const row = screen.getByRole('checkbox', { name: '“His”, Page 8' });
  expect(row).toBeChecked();
  await act(async () => {
    fireEvent.press(row);
  });
  expect(keepLeft).toHaveBeenCalledWith('l1', 'quote 0', false);
});

test('with no words it says where they come from', async () => {
  await open('words');
  expect(
    screen.getByText('No words yet. The ones you keep as you read show here.'),
  ).toBeTruthy();
});

test('what a friend left isn’t listed while it waits for a yes', async () => {
  useLoans.setState(({ loans }) => ({
    loans: loans.map(loan => ({
      ...loan,
      extras: { ...loan.extras, ask: true as const },
    })),
  }));
  await open('quotes');
  expect(screen.queryByText('Left by Jonah')).toBeNull();
});

test('a quote left halfway is a draft, and its tick makes it a page of the book', async () => {
  await open('quotes');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Add a quote' }));
  });
  await act(async () => {
    fireEvent.changeText(screen.getByLabelText('Quote'), 'She is tolerable');
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Later' }));
  });
  expect(screen.getByText('No page yet')).toBeTruthy();
  expect(await listPicks(db)).toEqual([]);
  expect(useQuotes.getState().quotes).toHaveLength(1);
  await act(async () => {
    fireEvent.press(
      screen.getByRole('button', {
        name: 'Put in the book, “She is tolerable”',
      }),
    );
  });
  expect(screen.queryByText('Drafts')).toBeNull();
  expect(
    screen.getByRole('checkbox', { name: '“She is tolerable”, No page' }),
  ).toBeChecked();
  expect(await listPicks(db)).toHaveLength(1);
});

test('a swipe in from the left edge goes back', async () => {
  await open('words');
  await swipeBack('copy-picks');
  expect(goBack).toHaveBeenCalledTimes(1);
});
