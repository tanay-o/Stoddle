// SPDX-License-Identifier: AGPL-3.0-or-later
/** Editing one page of your copy (1.2, F27): what the app gives the phone's text field and hears back. */
import React from 'react';
import { BackHandler, Dimensions } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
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
import type { OwnPage } from '../../src/domain/bookPages';
import { PageEditor } from '../../src/features/log/PageEditor';
import type { BookParts } from '../../src/ui/bookMesh';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock('../../src/ui/bookPages', () => ({
  FOOT: 34,
  OWN: { margin: 17, top: 24 },
  OWN_LINE: 1.36,
  PAGE_SCALE: 3.5,
  ownWordSize: () => 17,
  NOTE_LINE: 1.1,
  noteWordSize: () => 30,
  noteWords: () => ({ x: 10, y: 10, width: 100, height: 100 }),
  drawNoteWriting: () => {},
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
  makeStationerySkin: () => ({}),
}));
jest.mock('../../src/features/log/BookWithPage', () => ({
  openPose: () => ({}),
  pageInBook: () => ({ x: 0, y: 0, scale: 1 }),
  BookWithPage: () => null,
}));
jest.mock('../../src/ui/stationeryScene', () => ({
  drawStore: () => {},
  drawStationery: () => {},
  drawPackage: () => {},
}));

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
const onPlace = jest.fn();
const listen = jest.spyOn(BackHandler, 'addEventListener');

const PAGE: OwnPage = {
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
};
/** The page as its owner keeps it: what is changed on it comes back. */
function Kept({ start, ...props }: { start: OwnPage; putIn?: boolean }) {
  const [page, setPage] = React.useState(start);
  const to = (change: Partial<OwnPage>) =>
    setPage(now => ({ ...now, ...change }));
  return (
    <PageEditor
      page={page}
      totalPages={300}
      readAt={58}
      parts={{} as BookParts}
      note={null}
      onStuck={(...all) => {
        onStuck(...all);
        to({ stuck: all[0] });
      }}
      onAdd={item => {
        onAdd(item);
        to({
          stuck: [
            ...page.stuck,
            { id: `new ${page.stuck.length}`, item, x: 90, y: 90 } as Stuck,
          ],
        });
      }}
      onDraw={drawing => {
        onDraw(drawing);
        to({ drawing });
      }}
      onChange={onChange}
      onAction={onAction}
      onPlace={at => {
        onPlace(at);
        to({ page: at });
      }}
      onPutIn={props.putIn === false ? undefined : onPutIn}
      onDone={onDone}
    />
  );
}
const show = (change: Partial<OwnPage> = {}, putIn = true) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 780 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <Kept key={change.id} start={{ ...PAGE, ...change }} putIn={putIn} />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  await show();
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

/** The bar is drawn last over the packages, which have a heading of their own. */
const title = () => screen.getAllByRole('header').at(-1)!.props.children;
/** From Write to Stickers, with nothing drawn. */
async function toStickers() {
  await pressRole('button', 'Done writing');
  await pressRole('button', 'Skip');
}

test('the tick puts the keyboard away, and every step follows the one before', async () => {
  expect(title()).toBe('Write');
  await pressRole('button', 'Done writing');
  expect(Commands.blurField).toHaveBeenCalled();
  expect(title()).toBe('Draw');
  expect(screen.getByLabelText('Step 2 of 5')).toBeTruthy();
  await pressRole('button', 'Skip');
  expect(title()).toBe('Stickers');
  expect(screen.getByTestId('stationery-store')).toBeTruthy();
  await pressRole('button', 'Done');
  expect(title()).toBe('Your page');
  await pressRole('button', 'Next');
  expect(title()).toBe('Where does it go?');
  await pressRole('button', 'Put in the book');
  expect(onPutIn).toHaveBeenCalledTimes(1);
});

test('Skip says Done once there is something on the page', async () => {
  await show({ id: 'bare', stuck: [] });
  await toStickers();
  expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
});

test('what is picked brings the page up to be placed, and more can be added', async () => {
  await show({ id: 'bare', stuck: [] });
  await toStickers();
  await pressRole('button', 'Open');
  await pressRole('button', 'Add to page');
  expect(onAdd).toHaveBeenCalledWith({
    kind: 'note',
    colour: 'normal-Yellow',
    shape: 'square',
  });
  // It is up: what is on it can be moved.
  const note = () => screen.getByLabelText('Yellow sticky note');
  expect(note().props.accessibilityActions).toHaveLength(2);
  await pressRole('button', 'Add more');
  expect(note().props.accessibilityActions).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy();
  // The page in the corner comes back at a tap too.
  await pressRole('button', 'Your page');
  await pressRole('button', 'Done');
  expect(title()).toBe('Your page');
});

test('what is stuck on is named, and one can be taken off without a finger', async () => {
  await toStickers();
  await pressRole('button', 'Your page');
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
  await show({ id: 'p2', text: '', marks: [], stuck: [] });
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

test('Skip is there until something is drawn, then a tick', async () => {
  expect(screen.queryByTestId('draw-here')).toBeNull();
  await pressRole('button', 'Done writing');
  expect(screen.getByTestId('draw-here')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Pen' })).toBeChecked();
  expect(screen.queryByRole('button', { name: 'Done drawing' })).toBeNull();
  await finger([10, 10], [10, 40]);
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
  await pressRole('button', 'Done drawing');
  expect(screen.queryByTestId('draw-here')).toBeNull();
  expect(title()).toBe('Stickers');
});

test('a photo starts at drawing, and Back leaves from there', async () => {
  await show({ id: 'photo', kind: 'photo', photo: 'data:page' });
  expect(title()).toBe('Draw');
  await pressRole('button', 'Back');
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('things on the page can be moved only while things are added', async () => {
  const can = () =>
    screen
      .getByLabelText('Neon pink sticky note')
      .props.accessibilityActions.map((a: { label: string }) => a.label);
  expect(can()).toEqual([]);
  await pressRole('button', 'Done writing');
  expect(can()).toEqual([]);
  await pressRole('button', 'Skip');
  expect(can()).toEqual([]);
  await pressRole('button', 'Your page');
  expect(can()).toEqual(['Write', 'Take off']);
});

test('Back goes one step back before it leaves the page', async () => {
  await toStickers();
  await pressRole('button', 'Open');
  await pressRole('button', 'Back');
  // The package first.
  expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy();
  await pressRole('button', 'Done');
  await pressRole('button', 'Next');
  const names: string[] = [];
  for (let i = 0; i < 5; i++) {
    await pressRole('button', 'Back');
    names.push(title());
  }
  // Coming back to Stickers the page is up, with what is on it; then it goes to the corner.
  expect(names).toEqual(['Your page', 'Stickers', 'Stickers', 'Draw', 'Write']);
  expect(onDone).not.toHaveBeenCalled();
  await pressRole('button', 'Back');
  expect(onDone).toHaveBeenCalledTimes(1);
});

const openNote = async () => {
  await toStickers();
  await pressRole('button', 'Your page');
  await fireEvent(
    screen.getByLabelText('Neon pink sticky note'),
    'accessibilityAction',
    { nativeEvent: { actionName: 'write' } },
  );
};
const noteField = () =>
  screen
    .getByTestId('note-editor')
    .queryAll(node => node.type === 'StoddlePageField')[0];

test('a note is typed on, without a highlighter, and told as it is typed', async () => {
  await openNote();
  expect(noteField().props).toMatchObject({
    label: 'Sticky note',
    colourNames: [],
    actionIds: [],
  });
  await act(async () => {
    noteField().props.onFieldChange({
      nativeEvent: { text: 'Mud!', marks: '[]' },
    });
  });
  expect(onStuck).toHaveBeenLastCalledWith(
    [{ ...stuck[0], text: 'Mud!' }, stuck[1]],
    true,
  );
  await act(async () => {
    fireEvent.press(
      within(screen.getByTestId('note-editor')).getByRole('button', {
        name: 'Done',
      }),
    );
  });
  expect(onStuck).toHaveBeenLastCalledWith([
    { ...stuck[0], text: 'Mud!' },
    stuck[1],
  ]);
  expect(screen.queryByTestId('note-editor')).toBeNull();
});

test('a note says when it can hold no more letters', async () => {
  await openNote();
  await act(async () => {
    noteField().props.onFieldChange({
      nativeEvent: { text: 'a'.repeat(201), marks: '[]' },
    });
  });
  expect(
    screen.getByText("A note holds 200 letters. The rest won't be kept."),
  ).toBeTruthy();
  expect(onStuck.mock.lastCall![0][0].text).toHaveLength(200);
});

test('a note is drawn on in its own points, and Back on Android goes to the page', async () => {
  await openNote();
  await pressRole('radio', 'Pen');
  expect(screen.getByRole('radio', { name: 'Type' })).not.toBeChecked();
  await act(async () => {
    fireGestureHandler(getByGestureTestId('draw'), [
      { state: State.BEGAN, x: 20, y: 20 },
      { state: State.ACTIVE, x: 60, y: 60 },
      { state: State.END, x: 60, y: 60 },
    ]);
  });
  const [drawn] = onStuck.mock.lastCall![0] as [{ drawing: Stroke[] }];
  expect(drawn.drawing).toHaveLength(1);
  const handler = listen.mock.lastCall![1] as () => boolean;
  await act(async () => {
    handler();
  });
  expect(screen.queryByTestId('note-editor')).toBeNull();
  expect(onDone).not.toHaveBeenCalled();
});

test('a stroke is kept in the page’s points and the chosen colour, and Undo takes it back', async () => {
  await pressRole('button', 'Done writing');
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
  await pressRole('button', 'Done writing');
  await pressRole('radio', 'Red');
  await pressRole('radio', 'Highlighter');
  expect(screen.getByRole('radio', { name: 'Yellow' })).toBeChecked();
  await pressRole('radio', 'Eraser');
  expect(screen.queryByRole('radio', { name: 'Yellow' })).toBeNull();
  await pressRole('radio', 'Pen');
  expect(screen.getByRole('radio', { name: 'Red' })).toBeChecked();
});

/** To the last step. */
async function toPlace(change: Partial<OwnPage> = {}, putIn = true) {
  await show({ id: 'placed', ...change }, putIn);
  await toStickers();
  await pressRole('button', 'Done');
  await pressRole('button', 'Next');
}

test('it goes at the front, on a page or at the back', async () => {
  await toPlace();
  const at = (name: string) => screen.getByRole('radio', { name });
  expect(at('On a page')).toBeChecked();
  expect(
    screen.getByLabelText('Page number').props.accessibilityValue.text,
  ).toBe('Page 84');
  await pressRole('radio', 'At the front');
  expect(onPlace).toHaveBeenLastCalledWith(0);
  expect(at('At the front')).toBeChecked();
  expect(screen.queryByTestId('page-wheel')).toBeNull();
  await pressRole('radio', 'At the back');
  expect(onPlace).toHaveBeenLastCalledWith(1_000_000);
  await pressRole('radio', 'On a page');
  expect(onPlace).toHaveBeenLastCalledWith(84);
});

test('the number is scrolled to, or typed after a tap on it', async () => {
  await toPlace();
  const wheel = () => screen.getByLabelText('Page number');
  await fireEvent(wheel(), 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  expect(onPlace).toHaveBeenLastCalledWith(85);
  await fireEvent.press(
    screen.getByTestId('page-wheel-tap', { includeHiddenElements: true }),
  );
  const typed = () => screen.getByLabelText('Page number');
  // Nothing is under the keyboard to be tapped by mistake.
  expect(screen.queryByRole('button', { name: 'Put in the book' })).toBeNull();
  await fireEvent.changeText(typed(), '301');
  await pressRole('button', 'Use this number');
  expect(screen.getByText('From 1 to 300')).toBeTruthy();
  expect(onPlace).toHaveBeenLastCalledWith(85);
  await fireEvent.changeText(typed(), '120');
  await pressRole('button', 'Use this number');
  expect(onPlace).toHaveBeenLastCalledWith(120);
  expect(wheel().props.accessibilityValue.text).toBe('Page 120');
});

test('Back puts the number’s keyboard away first', async () => {
  await toPlace();
  await fireEvent.press(
    screen.getByTestId('page-wheel-tap', { includeHiddenElements: true }),
  );
  await pressRole('button', 'Back');
  expect(title()).toBe('Where does it go?');
  expect(screen.getByTestId('page-wheel')).toBeTruthy();
});

test('a page at the front has the page being read ready on the wheel', async () => {
  await toPlace({ page: 0 });
  expect(screen.getByRole('radio', { name: 'At the front' })).toBeChecked();
  await pressRole('radio', 'On a page');
  expect(onPlace).toHaveBeenLastCalledWith(58);
});

test('a page already in the book ends with Done', async () => {
  await toPlace({}, false);
  expect(screen.queryByRole('button', { name: 'Put in the book' })).toBeNull();
  await pressRole('button', 'Done');
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('a draft can be opened at its last step, and shows no number yet', async () => {
  expect(screen.getByText('84')).toBeTruthy();
  await show({ id: 'draft', draft: true });
  expect(screen.queryByText('84')).toBeNull();
});
