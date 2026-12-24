// SPDX-License-Identifier: AGPL-3.0-or-later
/** Editing one page of your copy (1.2, F27): what the app gives the phone's text field and hears back. */
import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Commands } from '../../modules/page-field/src/StoddlePageFieldNativeComponent';
import type { Stuck } from '../../src/domain/stuck';
import { PageEditor } from '../../src/features/log/PageEditor';

jest.mock('../../src/ui/bookPages', () => ({
  FOOT: 34,
  OWN: { margin: 17, top: 24 },
  OWN_LINE: 1.36,
  PAGE_SCALE: 3.5,
  ownWordSize: () => 17,
  paintPaper: jest.fn(() => null),
}));
jest.mock(
  '../../modules/page-field/src/StoddlePageFieldNativeComponent',
  () => ({
    __esModule: true,
    default: 'StoddlePageField',
    Commands: {
      undo: jest.fn(),
      redo: jest.fn(),
      blurField: jest.fn(),
      focusField: jest.fn(),
    },
  }),
);

jest.mock('../../src/ui/bookPhoto', () => ({ sizeOf: () => null }));
jest.mock('../../src/ui/stationerySkin', () => ({
  stationeryLook: () => ({ piece: { width: 100 } }),
}));
jest.mock('../../src/ui/stationeryScene', () => ({ drawStationery: () => {} }));

const onAdd = jest.fn();
const onStuck = jest.fn();
const stuck: Stuck[] = [
  {
    id: 'a',
    item: { kind: 'note', colour: 'neon-Pink', shape: 'heart' },
    x: 90,
    y: 90,
  },
  {
    id: 'b',
    item: { kind: 'tab', colour: 'normal-Blue' },
    side: 'right',
    at: 0.5,
  },
];
const onChange = jest.fn();
const onAction = jest.fn();
const onDone = jest.fn();
const listen = jest.spyOn(BackHandler, 'addEventListener');

beforeEach(async () => {
  jest.clearAllMocks();
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 780 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <PageEditor
          page={{
            id: 'p1',
            bookId: 'b1',
            page: 84,
            kind: 'written',
            text: 'The first worm!',
            marks: [{ start: 4, end: 14, colour: 'pink' }],
            stuck,
            photo: null,
            createdAt: 1,
            updatedAt: 1,
          }}
          note={null}
          onStuck={onStuck}
          onAdd={onAdd}
          onChange={onChange}
          onAction={onAction}
          onDone={onDone}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
});

const field = () =>
  screen
    .getByTestId('page-editor')
    .queryAll(node => node.type === 'StoddlePageField')[0];
const tell = (event: string, nativeEvent: object) =>
  act(async () => {
    field().props[event]({ nativeEvent });
  });
const state = (canUndo: boolean) => ({
  start: 0,
  end: 0,
  focused: true,
  canUndo,
  canRedo: false,
});

test('the field starts with the page’s words, highlights and handwriting', () => {
  expect(field().props).toMatchObject({
    initialText: 'The first worm!',
    initialMarks: '[{"start":4,"end":14,"colour":"pink"}]',
    label: 'Page 84',
    fontFamily: 'Caveat-Regular',
    hindiFamily: 'Kalam-Regular',
    colourTitles: ['Yellow', 'Pink', 'Blue', 'Green'],
    actionTitles: ['Keep quote', 'Keep word'],
  });
});

test('what is typed and highlighted is told with every change', async () => {
  await tell('onFieldChange', {
    text: 'Worm',
    marks: '[{"start":0,"end":4,"colour":"blue"}]',
  });
  expect(onChange).toHaveBeenCalledWith('Worm', [
    { start: 0, end: 4, colour: 'blue' },
  ]);
});

test('Undo works only when the phone has something to undo', async () => {
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await tell('onFieldState', state(true));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  });
  expect(Commands.undo).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
});

test('the menu’s own items hand over the selected words', async () => {
  await tell('onFieldAction', { id: 'word', text: 'worm', start: 10, end: 14 });
  expect(onAction).toHaveBeenCalledWith('word', 'worm');
});

test('Back on Android leaves the page', () => {
  const [, handler] = listen.mock.calls.find(
    ([name]) => name === 'hardwareBackPress',
  )!;
  expect((handler as () => boolean)()).toBe(true);
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('+ opens the things to stick on the page', async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Add to page' }));
  expect(onAdd).toHaveBeenCalledTimes(1);
  expect(Commands.blurField).toHaveBeenCalledTimes(1);
});

test('what is stuck on is named, and one can be taken off without a finger', async () => {
  const note = screen.getByLabelText('Neon pink sticky note');
  expect(screen.getByLabelText('Blue page tab')).toBeTruthy();
  await fireEvent(note, 'accessibilityAction', {
    nativeEvent: { actionName: 'remove' },
  });
  expect(onStuck).toHaveBeenCalledWith([stuck[1]]);
});

test('a page with words on it waits for a tap', () => {
  expect(Commands.focusField).not.toHaveBeenCalled();
});

test('a page with nothing on it opens ready to write on', async () => {
  const page = {
    id: 'p2',
    bookId: 'b1',
    page: 90,
    kind: 'written' as const,
    text: '',
    marks: [],
    stuck: [],
    photo: null,
    createdAt: 1,
    updatedAt: 1,
  };
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 780 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <PageEditor
          page={page}
          note={null}
          onStuck={onStuck}
          onAdd={onAdd}
          onChange={onChange}
          onAction={onAction}
          onDone={onDone}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  expect(Commands.focusField).toHaveBeenCalledTimes(1);
});
