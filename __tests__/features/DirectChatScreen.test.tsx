// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { DirectMessage } from '../../src/data/direct';
import { DirectChatScreen } from '../../src/features/messages/DirectChatScreen';
import { useDirect } from '../../src/stores/direct';
import { useIdentity } from '../../src/stores/identity';
import { useNearby } from '../../src/stores/nearby';
import { usePeople } from '../../src/stores/people';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@react-navigation/elements', () => ({ useHeaderHeight: () => 0 }));
jest.mock('react-native-keyboard-controller', () => {
  const { View } = require('react-native');
  return { KeyboardAvoidingView: View };
});

const T0 = Date.UTC(2026, 10, 25, 9, 0);
const msg = (over: Partial<DirectMessage>): DirectMessage => ({
  id: 'x',
  peer: 'off1ada',
  sender: 'off1ada',
  text: '',
  replyTo: null,
  quote: null,
  ts: T0,
  status: 'delivered',
  spoiler: false,
  ...over,
});

let send: jest.Mock;

async function renderThread(messages: DirectMessage[]) {
  send = jest.fn(async () => {});
  useDirect.setState({
    open: jest.fn(async () => {
      useDirect.setState({ peer: 'off1ada', messages, loaded: true });
    }),
    close: jest.fn(),
    send,
  } as never);
  await render(
    <DirectChatScreen
      navigation={{ setOptions: jest.fn(), navigate: jest.fn() } as never}
      route={{ params: { address: 'off1ada' } } as never}
    />,
  );
  await act(() => new Promise<void>(done => setTimeout(done, 0)));
}

beforeEach(() => {
  useIdentity.setState({ address: 'off1me' } as never);
  usePeople.setState({
    people: [
      {
        address: 'off1ada',
        name: 'Ada',
        look: { symbol: null, colour: null },
        about: '',
        firstSeen: 1,
        lastNear: null,
        nearCount: 0,
        lastMessage: null,
      },
    ],
  });
  useNearby.setState({ present: ['off1ada'], lostAt: {} });
  useDirect.setState({ blocked: [] });
});

test('a new conversation says how its messages travel', async () => {
  await renderThread([]);
  expect(
    screen.getByText(/They're nearby\. Your messages go straight to their phone/),
  ).toBeTruthy();
});

test('one time line opens the thread, and the status shows under your newest message only', async () => {
  await renderThread([
    msg({ id: 'a', text: 'Hi', ts: T0 }),
    msg({
      id: 'b',
      sender: 'off1me',
      text: 'Hey',
      ts: T0 + 60_000,
      status: 'delivered',
    }),
    msg({
      id: 'c',
      sender: 'off1me',
      text: 'Chapter 9?',
      ts: T0 + 120_000,
      status: 'sent',
    }),
  ]);
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(screen.getByText('Sent')).toBeTruthy();
  expect(screen.queryByText('Delivered')).toBeNull();
});

test('a message that could not go says so', async () => {
  await renderThread([
    msg({ id: 'a', sender: 'off1me', text: 'Hi', status: 'failed' }),
  ]);
  expect(screen.getByText("Didn't arrive")).toBeTruthy();
});

test('sending goes to the store; a long press on a bubble replies to it', async () => {
  await renderThread([msg({ id: 'a', text: 'Which edition?' })]);
  await act(() => fireEvent(screen.getByText('Which edition?'), 'longPress'));
  expect(screen.getByText('Replying to Ada')).toBeTruthy();
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Message'), 'Penguin'),
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Send' })),
  );
  expect(send).toHaveBeenCalledWith('Penguin', {
    replyTo: expect.objectContaining({ id: 'a' }),
    spoiler: false,
  });
});

test('blocked, there is no composer, only how to unblock', async () => {
  useDirect.setState({ blocked: ['off1ada'] });
  await renderThread([]);
  expect(screen.queryByLabelText('Message')).toBeNull();
  expect(screen.getByText(/You blocked Ada/)).toBeTruthy();
});

describe('Take back', () => {
  const mine = (over: Partial<DirectMessage>) =>
    msg({ sender: 'off1me', text: 'Not this', ...over });

  test('stands beside a message that waits, and one sent while they are away', async () => {
    useNearby.setState({ present: [], lostAt: {} });
    await renderThread([
      msg({ id: 'a', text: 'Hi', status: 'waiting' }),
      mine({ id: 'b', status: 'waiting' }),
      mine({ id: 'c', status: 'sent' }),
      mine({ id: 'd', status: 'delivered' }),
      mine({ id: 'e', status: 'failed' }),
    ]);
    expect(screen.getAllByRole('button', { name: 'Take back' })).toHaveLength(2);
  });

  test('is not there while a message is on its way to someone near', async () => {
    await renderThread([mine({ status: 'sent' })]);
    expect(screen.queryByRole('button', { name: 'Take back' })).toBeNull();
  });

  test('asks first, and says so when the message has gone', async () => {
    const takeBack = jest.fn(async () => false);
    await renderThread([mine({ id: 'b', status: 'waiting' })]);
    useDirect.setState({ takeBack } as never);
    await fireEvent.press(screen.getByRole('button', { name: 'Take back' }));
    expect(screen.getByText('Take this message back?')).toBeTruthy();
    expect(takeBack).not.toHaveBeenCalled();
    const buttons = screen.getAllByRole('button', { name: 'Take back' });
    await fireEvent.press(buttons[buttons.length - 1]!);
    expect(takeBack).toHaveBeenCalledWith('b');
    await act(() => new Promise<void>(done => setTimeout(done, 1100)));
    expect(screen.getByText('Too late to take back')).toBeTruthy();
  });
});
