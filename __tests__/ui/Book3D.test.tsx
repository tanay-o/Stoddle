// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Book3D } from '../../src/ui/Book3D';
import { forgetParts } from '../../src/ui/bookPartsKept';
import { makeSkin } from '../../src/ui/bookSkin';

jest.mock('../../src/ui/bookSkin', () => ({ makeSkin: jest.fn() }));
const skin = makeSkin as jest.Mock;

const show = async (onCover = () => {}, ready = true, onPages?: jest.Mock) => {
  await render(
    <GestureHandlerRootView>
      <Book3D
        title="Dune"
        author="Frank Herbert"
        front="data:front"
        spine={null}
        back={null}
        pages={544}
        condition="read"
        seed="r1"
        ready={ready}
        onCover={onCover}
        onPages={onPages}
        hint="Opens your copy"
      >
        <Text>flat cover</Text>
      </Book3D>
    </GestureHandlerRootView>,
  );
  await act(async () => {});
};
const book = () => screen.getByLabelText('Dune, cover');

beforeEach(() => {
  forgetParts();
  skin.mockReset();
  const image = { makeShaderOptions: () => ({}) };
  skin.mockReturnValue({
    strip: image,
    inside: image,
    edges: image,
    page: image,
  });
});

test('the book is drawn in 3D in place of the flat cover', async () => {
  await show();
  expect(screen.getByTestId('book-3d')).toBeTruthy();
  expect(screen.queryByText('flat cover')).toBeNull();
});

test('the flat cover stays while the book flies in, and when it can’t be drawn', async () => {
  await show(undefined, false);
  expect(screen.getByText('flat cover')).toBeTruthy();
  expect(skin).not.toHaveBeenCalled();
  await screen.unmount();
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  skin.mockImplementation(() => {
    throw new Error('no canvas');
  });
  await show();
  expect(screen.getByText('flat cover')).toBeTruthy();
  expect(screen.queryByTestId('book-3d')).toBeNull();
  warn.mockRestore();
});

test('a screen reader opens it and turns it to each side', async () => {
  const onCover = jest.fn();
  await show(onCover);
  await fireEvent(book(), 'accessibilityTap');
  expect(onCover).toHaveBeenCalledTimes(1);
  expect(
    book().props.accessibilityActions.map((a: { label: string }) => a.label),
  ).toEqual(['Turn to spine', 'Turn to back', 'Turn to front']);
  await fireEvent(book(), 'accessibilityAction', {
    nativeEvent: { actionName: 'back' },
  });
  expect(book().props.accessibilityValue).toEqual({ text: 'Back' });
});

test('a screen reader can open its pages, where they can be opened', async () => {
  const onPages = jest.fn();
  await show(undefined, true, onPages);
  expect(book().props.accessibilityActions).toContainEqual({
    name: 'pages',
    label: 'Open the pages',
  });
  await fireEvent(book(), 'accessibilityAction', {
    nativeEvent: { actionName: 'pages' },
  });
  expect(onPages).toHaveBeenCalledWith(
    expect.objectContaining({
      parts: expect.anything(),
      turn: expect.any(Number),
    }),
  );
});

test('a book painted before is in 3D from its first frame, even while it flies in', async () => {
  await show();
  await screen.unmount();
  skin.mockClear();
  await show(undefined, false);
  expect(screen.getByTestId('book-3d')).toBeTruthy();
  expect(skin).not.toHaveBeenCalled();
});

test('held, it opens the book’s menu; one not on your shelf yet has none', async () => {
  const onHold = jest.fn();
  await render(
    <GestureHandlerRootView>
      <Book3D
        title="Dune"
        author="Frank Herbert"
        front="data:front"
        spine={null}
        back={null}
        pages={544}
        condition="read"
        seed="r1"
        onCover={() => {}}
        onHold={onHold}
      >
        <Text>flat cover</Text>
      </Book3D>
    </GestureHandlerRootView>,
  );
  await act(async () => {});
  await fireEvent(book(), 'accessibilityAction', {
    nativeEvent: { actionName: 'longpress' },
  });
  expect(onHold).toHaveBeenCalledTimes(1);
  await screen.unmount();
  await show();
  expect(
    book().props.accessibilityActions.map((a: { name: string }) => a.name),
  ).not.toContain('longpress');
});
