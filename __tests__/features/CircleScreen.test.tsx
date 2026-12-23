// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { CircleChatScreen as CircleScreen } from '../../src/features/circle/CircleChatScreen';
import { useChat } from '../../src/stores/chat';
import { useCircle } from '../../src/stores/circle';
import { useCircles } from '../../src/stores/circles';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const meta = (title: string) => ({
  title,
  author: 'Frank Herbert',
  totalPages: 300,
  wordsPerPage: 250,
  startDate: '2026-11-01',
  targetFinish: '2026-12-01',
});

const navigation = {
  setOptions: jest.fn(),
  setParams: jest.fn(),
  navigate: jest.fn(),
  getParent: () => ({ setOptions: jest.fn() }),
};

jest.mock('@react-navigation/elements', () => ({
  ...jest.requireActual('@react-navigation/elements'),
  useHeaderHeight: () => 0,
}));

beforeEach(() => {
  jest.clearAllMocks();
  useChat.setState({
    open: jest.fn(),
    close: jest.fn(),
    messages: [],
    loaded: true,
    unread: {},
  } as never);
  useCircles.setState({ activeCircleId: 'c1' });
  useCircle.setState({
    circleId: 'c1',
    name: 'Arrakis Readers',
    books: [
      { id: 'main', book: meta('Dune'), binding: 'ochre' },
      { id: 'b2', book: meta('Dune Messiah'), binding: 'plum' },
    ],
    bookId: 'main',
    book: meta('Dune'),
    binding: 'ochre',
    members: [],
  } as never);
});

test('opened from a cover on Circles, the circle shows that book', async () => {
  await render(
    <CircleScreen
      navigation={navigation as any}
      route={{ params: { bookId: 'b2' } } as any}
    />,
  );
  expect(useCircle.getState().bookId).toBe('b2');
  expect(screen.getAllByText('Dune Messiah').length).toBeGreaterThan(0);
  expect(navigation.setParams).toHaveBeenCalledWith({ bookId: undefined });
});

test('opened without a book, the circle keeps the one it shows', async () => {
  await render(
    <CircleScreen navigation={navigation as any} route={{} as any} />,
  );
  expect(useCircle.getState().bookId).toBe('main');
  expect(navigation.setParams).not.toHaveBeenCalled();
});

test('the circle is a chat: its bar opens Circle info, and a switch picks the book or circle chat', async () => {
  await render(
    <CircleScreen navigation={navigation as any} route={{} as any} />,
  );
  const options = navigation.setOptions.mock.calls.at(-1)?.[0];
  expect(options.title).toBe('Arrakis Readers');
  expect(screen.getByRole('tab', { name: 'Circle chat' })).toBeTruthy();
  expect(screen.getByLabelText('Message')).toBeTruthy();
  expect(
    screen.getByText(
      'Nobody has said anything yet. What do you think of Dune so far?',
    ),
  ).toBeTruthy();
});

test("my bubble is in the circle's cloth", async () => {
  const { useIdentity } = require('../../src/stores/identity');
  const { accents } = require('../../src/ui/theme');
  useIdentity.setState({ address: 'off1me' });
  useCircles.setState({
    activeCircleId: 'c1',
    circles: [{ id: 'c1', name: 'Arrakis Readers', binding: 'oxblood' }],
  } as never);
  useChat.setState({
    messages: [
      {
        id: 'm1',
        circleId: 'c1',
        sender: 'off1me',
        text: 'Mine',
        page: 0,
        chapter: null,
        replyTo: null,
        quote: null,
        ts: Date.now(),
        status: 'delivered',
        bookId: 'main',
        spoiler: false,
      },
    ],
  } as never);
  await render(
    <CircleScreen
      navigation={navigation as any}
      route={{ params: {} } as any}
    />,
  );
  const text = await screen.findByText('Mine');
  let node: any = text;
  const backgrounds: string[] = [];
  while (node) {
    const flat = [node.props?.style].flat(Infinity).filter(Boolean);
    for (const s of flat)
      if (s.backgroundColor) backgrounds.push(s.backgroundColor);
    node = node.parent;
  }
  expect(backgrounds[0]).toBe(accents.oxblood.light.buckram);
});
