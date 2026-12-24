// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { BookQuote } from '../../src/domain/quotes';
import { QuotesSection } from '../../src/features/log/QuotesSection';
import { useQuotes } from '../../src/stores/quotes';

const quote: BookQuote = {
  id: 'q1',
  bookId: 'b1',
  text: 'The sleeper must awaken.',
  page: 14,
  createdAt: 2,
};
const lines = [
  {
    quoteId: 'q1',
    endedAt: 2,
    title: '“The sleeper must awaken.”',
    detail: 'p. 14',
  },
  { sessionId: 's1', endedAt: 1, title: '“Logged”', detail: null },
];

let edit: jest.Mock;
let remove: jest.Mock;
let restore: jest.Mock;
const onOpenSession = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  edit = jest.fn(async () => null);
  remove = jest.fn(async () => {});
  restore = jest.fn(async () => {});
  useQuotes.setState({ quotes: [quote], loaded: true, edit, remove, restore });
});

const show = () =>
  render(
    <QuotesSection
      lines={lines}
      totalPages={300}
      empty="None"
      onOpenSession={onOpenSession}
    />,
  );

test("a session's quote opens its session, and a quote of its own opens by itself", async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText('“Logged”')));
  expect(onOpenSession).toHaveBeenCalledWith('s1');
  expect(screen.queryByLabelText('Quote')).toBeNull();
  await act(() => fireEvent.press(screen.getByText(lines[0]!.title)));
  expect(screen.getByLabelText('Quote').props.value).toBe(quote.text);
  expect(screen.getByLabelText('Page').props.value).toBe('14');
});

test('a changed quote is saved, and a bad page says why', async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText(lines[0]!.title)));
  await act(() => fireEvent.changeText(screen.getByLabelText('Page'), '15'));
  edit.mockResolvedValueOnce('PAGE_OUT_OF_RANGE');
  await act(async () => fireEvent.press(screen.getByText('Save')));
  expect(screen.getByText('The page needs to be from 1 to 300.')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText('Save')));
  expect(edit).toHaveBeenLastCalledWith(
    'q1',
    { text: quote.text, page: 15 },
    300,
  );
  expect(screen.queryByLabelText('Quote')).toBeNull();
});

test('a quote of two paragraphs is edited as one text, as on a scanned page', async () => {
  const two = { ...quote, text: 'One paragraph.\nAnother.' };
  useQuotes.setState({ quotes: [two] });
  await show();
  await act(() => fireEvent.press(screen.getByText(lines[0]!.title)));
  const field = screen.getByLabelText('Quote');
  expect(field.props).toMatchObject({
    value: two.text,
    multiline: true,
    autoCorrect: false,
    spellCheck: false,
  });
  const text = 'One paragraph.\nAnother one.';
  await act(() => fireEvent.changeText(field, text));
  await act(async () => fireEvent.press(screen.getByText('Save')));
  expect(edit).toHaveBeenCalledWith('q1', { text, page: 14 }, 300);
});

test('a deleted quote can be put back', async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText(lines[0]!.title)));
  await act(async () => fireEvent.press(screen.getByText('Delete quote')));
  expect(remove).toHaveBeenCalledWith('q1');
  await act(async () => fireEvent.press(screen.getByText('Undo')));
  expect(restore).toHaveBeenCalledWith(quote);
});
