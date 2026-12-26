// SPDX-License-Identifier: AGPL-3.0-or-later
/** Keeping a page as it is made (1.2, F24): letters once typing pauses, everything else at once. */
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import type { OwnPage } from '../../src/domain/bookPages';
import type { StuckNote } from '../../src/domain/stuck';
import { OwnPageEditor } from '../../src/features/log/OwnPageEditor';
import { useBookPages } from '../../src/stores/bookPages';

const mockEditor = jest.fn();
const mockStore = jest.fn();
jest.mock('../../src/features/log/PageEditor', () => ({
  PageEditor: (props: unknown) => {
    mockEditor(props);
    return null;
  },
}));
jest.mock('../../src/features/log/StationeryStore', () => ({
  StationeryStore: (props: unknown) => {
    mockStore(props);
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
const editor = () => mockEditor.mock.lastCall![0];

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  useBookPages.setState({ change });
  await render(
    <OwnPageEditor page={page} totalPages={300} onDone={jest.fn()} />,
  );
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
    editor().onAdd(1);
  });
  expect(mockStore.mock.lastCall![0].first).toBe(1);
  await act(async () => {
    mockStore.mock.lastCall![0].onPick({ kind: 'strip', colour: 'neon-Pink' });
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
  expect(screen.toJSON()).toBeTruthy();
});
