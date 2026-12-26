// SPDX-License-Identifier: AGPL-3.0-or-later
/** Editing one page of your copy (1.2, F27): what the app gives the phone's text field and hears back. */
import React from 'react';
import { BackHandler, Dimensions } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { State } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Commands } from '../../modules/page-field/src/StoddlePageFieldNativeComponent';
import { LEAF } from '../../src/domain/book3d';
import type { Stroke } from '../../src/domain/drawing';
import type { Stuck } from '../../src/domain/stuck';
import { PageEditor } from '../../src/features/log/PageEditor';
import { swipeBack } from '../../test-support/swipeBack';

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
const onDraw = jest.fn();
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
const onPutIn = jest.fn();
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
            drawing: [],
            photo: null,
            createdAt: 1,
            updatedAt: 1,
          }}
          note={null}
          onStuck={onStuck}
          onAdd={onAdd}
          onDraw={onDraw}
          onChange={onChange}
          onAction={onAction}
          onPutIn={onPutIn}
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

test('a swipe in from the left edge leaves the page', async () => {
  await swipeBack('page-editor');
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
    drawing: [],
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
          onDraw={onDraw}
          onChange={onChange}
          onAction={onAction}
          onDone={onDone}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  expect(Commands.focusField).toHaveBeenCalledTimes(1);
});

const pressRole = (role: 'radio' | 'tab' | 'button', name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole(role, { name }));
  });
/** The page's size on this screen against its own points. */
const scale = (Dimensions.get('window').width * 264) / 360 / LEAF.width;
/** A finger's way across the page, in its own points. */
const finger = (...points: [number, number][]) =>
  act(async () => {
    const at = ([x, y]: [number, number]) => ({ x: x * scale, y: y * scale });
    fireGestureHandler(getByGestureTestId('draw'), [
      { state: State.BEGAN, ...at(points[0]) },
      ...points.map(p => ({ state: State.ACTIVE, ...at(p) })),
      { state: State.END, ...at(points[points.length - 1]) },
    ]);
  });

test('a page opens to write on; Draw brings out the tools', async () => {
  expect(screen.queryByTestId('draw-here')).toBeNull();
  await pressRole('tab', 'Draw');
  expect(screen.getByTestId('draw-here')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Pen' })).toBeChecked();
  await pressRole('tab', 'Write');
  expect(screen.queryByRole('radio', { name: 'Pen' })).toBeNull();
});

test('nothing is added while drawing, and nothing is drawn while things are moved', async () => {
  const add = () => screen.queryByRole('button', { name: 'Add to page' });
  expect(add()).toBeTruthy();
  await pressRole('tab', 'Draw');
  expect(add()).toBeNull();
  await pressRole('tab', 'Write');
  expect(add()).toBeTruthy();
  expect(screen.queryByTestId('draw-here')).toBeNull();
});

test('a stroke is kept in the page’s points and the chosen colour, and Undo takes it back', async () => {
  await pressRole('tab', 'Draw');
  await pressRole('radio', 'Red');
  await finger([10, 10], [10, 40], [40, 40]);
  const [drawn] = onDraw.mock.calls[0]![0] as Stroke[];
  expect(drawn).toMatchObject({ tool: 'pen', colour: 'red' });
  expect(drawn!.points.slice(0, 2)).toEqual([10, 10]);
  expect(drawn!.points.slice(-2)).toEqual([40, 40]);
  await pressRole('button', 'Undo');
  expect(onDraw).toHaveBeenLastCalledWith([]);
});

test('each tool keeps its own colour, and the eraser has none', async () => {
  await pressRole('tab', 'Draw');
  await pressRole('radio', 'Red');
  await pressRole('radio', 'Highlighter');
  expect(screen.getByRole('radio', { name: 'Yellow' })).toBeChecked();
  await pressRole('radio', 'Eraser');
  expect(screen.queryByRole('radio', { name: 'Yellow' })).toBeNull();
  await pressRole('radio', 'Pen');
  expect(screen.getByRole('radio', { name: 'Red' })).toBeChecked();
});

test('a draft can be put in the book from its page, unless it is being drawn on', async () => {
  const putIn = () => screen.queryByRole('button', { name: 'Put in the book' });
  expect(
    screen.getByText('Until then it stays a draft, only on this phone.'),
  ).toBeTruthy();
  await act(async () => {
    fireEvent.press(putIn()!);
  });
  expect(onPutIn).toHaveBeenCalledTimes(1);
  await act(async () => {
    fireEvent.press(screen.getByRole('tab', { name: 'Draw' }));
  });
  expect(putIn()).toBeNull();
});
