// SPDX-License-Identifier: AGPL-3.0-or-later
/** Editing one page of your copy (1.2, F27): what the app gives the phone's text field and hears back. */
import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Commands } from '../../modules/page-field/src/StoddlePageFieldNativeComponent';
import { PageEditor } from '../../src/features/log/PageEditor';

jest.mock('../../src/ui/bookPages', () => ({
  FOOT: 34,
  MARGIN: 22,
  PAGE_SCALE: 3.5,
  TOP: 54,
  paintPaper: jest.fn(() => null),
}));
jest.mock(
  '../../modules/page-field/src/StoddlePageFieldNativeComponent',
  () => ({
    __esModule: true,
    default: 'StoddlePageField',
    Commands: { undo: jest.fn(), redo: jest.fn() },
  }),
);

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
      <PageEditor
        page={{
          key: 'p1',
          page: 84,
          heading: 'You thought',
          hand: 'written',
          text: 'The first worm!',
          marks: [{ start: 4, end: 14, colour: 'pink' }],
        }}
        seed="b1"
        onChange={onChange}
        onAction={onAction}
        onDone={onDone}
      />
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
    actionTitles: ['Keep Quote', 'Save Word'],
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
