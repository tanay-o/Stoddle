// SPDX-License-Identifier: AGPL-3.0-or-later
/** Keeping a page as it is made (1.2, F24): letters once typing pauses, everything else at once. */
import React from 'react';
import { act, render } from '@testing-library/react-native';

import type { OwnPage } from '../../src/domain/bookPages';
import type { StuckNote } from '../../src/domain/stuck';
import { OwnPageEditor } from '../../src/features/log/OwnPageEditor';
import { useBookPages } from '../../src/stores/bookPages';
import { useQuotes } from '../../src/stores/quotes';
import type { BookParts } from '../../src/ui/bookMesh';

const mockEditor = jest.fn();
jest.mock('../../src/features/log/PageEditor', () => ({
  PageEditor: (props: unknown) => {
    mockEditor(props);
    return null;
  },
}));
jest.mock('../../src/stores/bookPages', () => ({
  ...jest.requireActual('../../src/stores/bookPages'),
  dragIsNews: jest.fn(async () => true),
}));

const note: StuckNote = {
  id: 'n',
  item: { kind: 'note', colour: 'normal-Yellow', shape: 'square' },
  x: 80,
  y: 80,
};
const page: OwnPage = {
  id: 'p1',
  bookId: 'b1',
  page: 84,
  kind: 'written',
  text: 'Fear',
  marks: [],
  stuck: [note],
  drawing: [],
  photo: null,
  createdAt: 1,
  updatedAt: 1,
};
const change = jest.fn(async () => {});
const move = jest.fn(async () => {});
const finish = jest.fn(async () => {});
const addQuote = jest.fn(async () => null);
const onDone = jest.fn();
const show = (one: OwnPage) =>
  render(
    <OwnPageEditor
      key={one.id}
      page={one}
      totalPages={300}
      readAt={84}
      parts={{} as BookParts}
      onDone={onDone}
    />,
  );
const editor = () => mockEditor.mock.lastCall![0];

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  useBookPages.setState({ change, move, finish });
  useQuotes.setState({ add: addQuote as any });
  await show(page);
});
afterEach(() => {
  jest.useRealTimers();
});

test('letters on a note are saved together, and what is done after them is newer', async () => {
  const typed = [{ ...note, text: 'Mud' }];
  await act(async () => {
    editor().onStuck([{ ...note, text: 'M' }], true);
    editor().onStuck(typed, true);
  });
  expect(change).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(700);
  });
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenLastCalledWith(page, { stuck: typed });

  // Taken off while its last letters wait: they don't bring it back.
  await act(async () => {
    editor().onChange('Fear not', []);
    editor().onStuck(typed, true);
    editor().onStuck([]);
    jest.advanceTimersByTime(700);
  });
  expect(change).toHaveBeenLastCalledWith(page, {
    text: 'Fear not',
    marks: [],
  });
  expect(change).toHaveBeenCalledWith(page, { stuck: [] });
});

test('what is picked flies in, and says once that it can be moved', async () => {
  await act(async () => {
    editor().onAdd({ kind: 'strip', colour: 'neon-Pink' });
  });
  const [, saved] = change.mock.lastCall! as unknown as [
    OwnPage,
    { stuck: { id: string }[] },
  ];
  expect(saved.stuck).toHaveLength(2);
  expect(editor()).toMatchObject({ arriving: saved.stuck[1]!.id, hint: true });
  await act(async () => {
    editor().onStuck(saved.stuck);
  });
  expect(editor().hint).toBe(false);
});

test('where it goes is saved as it is chosen, and a draft is then put in the book', async () => {
  expect(editor().onPutIn).toBeUndefined();
  const draft: OwnPage = { ...page, id: 'p2', draft: true };
  await show(draft);
  await act(async () => {
    editor().onPlace(120);
  });
  expect(move).toHaveBeenCalledWith(draft, 120);
  expect(finish).not.toHaveBeenCalled();
  await act(async () => {
    editor().onPutIn();
  });
  expect(finish).toHaveBeenCalledWith(draft);
  expect(onDone).toHaveBeenCalledTimes(1);
});

test.each([
  ['a page in the book', {}, 84],
  // Its place isn't chosen yet.
  ['a blank page still being made', { draft: true }, null],
  // Its number was read off the page.
  ['a scanned page still being made', { draft: true, kind: 'printed' }, 84],
  ['a page at the front', { page: 0 }, null],
] as [string, Partial<OwnPage>, number | null][])(
  'a quote kept from %s has the right page number',
  async (_, but, at) => {
    await show({ ...page, id: 'p3', ...but });
    await act(async () => {
      editor().onAction('quote', 'Fear');
    });
    expect(addQuote).toHaveBeenCalledWith(
      'b1',
      { text: 'Fear', page: at },
      300,
    );
  },
);
