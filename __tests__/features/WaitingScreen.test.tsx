// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Loan } from '../../src/domain/loans';
import { WaitingScreen } from '../../src/features/messages/WaitingScreen';
import { showCameBack } from '../../src/features/loans/WhatCameBack';
import { useCircles } from '../../src/stores/circles';
import { useDirect } from '../../src/stores/direct';
import { useFriends } from '../../src/stores/friends';
import { useIdentity } from '../../src/stores/identity';
import { useLoans } from '../../src/stores/loans';
import { useNearby } from '../../src/stores/nearby';
import { usePeople } from '../../src/stores/people';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/loans/WhatCameBack', () => ({
  showCameBack: jest.fn(),
}));
// The gesture is the library's; a swipe here is what it reports.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ children, onSwipeableWillOpen, enabled }: any) => (
      <View testID="swipe" {...{ onSwipe: onSwipeableWillOpen, enabled }}>
        {children}
      </View>
    ),
  };
});

const navigate = jest.fn();
const loan = (over: Partial<Loan>) =>
  ({
    id: 'L1',
    bookId: 'b1',
    role: 'borrower',
    peer: { address: 'off1wren', name: 'Wren', emoji: '', colour: '' },
    edition: { title: 'Klara and the Sun', author: 'Kazuo Ishiguro' },
    state: 'offered',
    returnBy: null,
    createdAt: 1,
    restored: false,
    closedAt: null,
    ...over,
  } as unknown as Loan);

const answers = {
  accept: jest.fn(async (id: string) => gone(id)),
  decline: jest.fn(async (id: string) => gone(id)),
  confirmGiveBack: jest.fn(async (id: string) => gone(id)),
};
const gone = (id: string) =>
  useLoans.setState(s => ({ loans: s.loans.filter(l => l.id !== id) }));

beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({ address: 'off1me' } as never);
  useNearby.setState({ present: ['off1wren'], lostAt: {} });
  useDirect.setState({ inbox: [], blocked: [] });
  useFriends.setState({ friends: [], reviewDue: 0 });
  useCircles.setState({ requests: [], joinRequests: [] });
  usePeople.setState({ loaded: true, people: [] });
  useLoans.setState({ loans: [loan({})], ...answers } as never);
});

const show = () =>
  render(
    <WaitingScreen
      navigation={{ navigate } as any}
      route={{ params: { address: 'off1wren' } } as any}
    />,
  );
const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
const swipe = (direction: 'left' | 'right', at = 0) =>
  act(async () => {
    fireEvent(screen.getAllByTestId('swipe')[at], 'swipe', direction);
  });

test('everything from one person, in the ring’s order of books, requests, messages', async () => {
  useLoans.setState({
    loans: [
      loan({}),
      loan({
        id: 'L2',
        role: 'lender',
        state: 'giving_back',
        edition: { title: 'Dune Messiah' } as never,
      }),
      loan({ id: 'L3', peer: { address: 'off1else', name: 'Else' } as never }),
      loan({ id: 'L4', state: 'active' }),
    ],
  });
  useCircles.setState({
    requests: [{ from: 'off1wren', name: 'Wren', circleName: 'Slow Sundays' }],
  });
  useDirect.setState({
    inbox: [
      {
        kind: 'direct',
        id: 'off1wren',
        title: 'Wren',
        last: 'Hello',
        lastSender: 'off1wren',
        ts: 5,
        unread: 2,
        spoiler: false,
        joinedAt: null,
      },
    ],
  });
  await show();
  expect(screen.getByTestId('ring-book-message-request')).toBeTruthy();
  expect(screen.getAllByTestId('swipe')).toHaveLength(3);
  const tree = JSON.stringify(screen.toJSON());
  const at = [
    'Klara and the Sun',
    'Dune Messiah',
    'Slow Sundays',
    '2 new messages',
  ].map(t => tree.indexOf(t));
  expect([...at].sort((a, b) => a - b)).toEqual(at);
  expect(at[0]).toBeGreaterThan(-1);
  await act(async () => {
    fireEvent.press(screen.getByTestId('waiting-message'));
  });
  expect(navigate).toHaveBeenCalledWith('Direct', { address: 'off1wren' });
});

test('a button and a swipe give the same answer, once', async () => {
  await show();
  await press('Accept, Klara and the Sun');
  expect(answers.accept).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Nothing is waiting from Wren.')).toBeTruthy();

  await act(async () => useLoans.setState({ loans: [loan({})] }));
  await swipe('right');
  expect(answers.accept).toHaveBeenCalledTimes(2);
  expect(answers.accept).toHaveBeenLastCalledWith('L1');

  await act(async () => useLoans.setState({ loans: [loan({})] }));
  await swipe('left');
  expect(answers.decline).toHaveBeenCalledTimes(1);
});

test('a second answer while the first is on its way does nothing', async () => {
  let done = () => {};
  answers.accept.mockImplementationOnce(
    () => new Promise<void>(resolve => (done = resolve)),
  );
  await show();
  await swipe('right');
  await swipe('left');
  expect(answers.decline).not.toHaveBeenCalled();
  await act(async () => done());
});

test('a book coming back: yes shows what came with it, not yet doesn’t', async () => {
  const back = loan({ role: 'lender', state: 'giving_back' });
  useLoans.setState({ loans: [back] });
  await show();
  await press('Not yet, Klara and the Sun');
  expect(answers.confirmGiveBack).toHaveBeenCalledWith('L1', false);
  expect(showCameBack).not.toHaveBeenCalled();
  await act(async () => useLoans.setState({ loans: [back] }));
  await swipe('right');
  expect(answers.confirmGiveBack).toHaveBeenLastCalledWith('L1', true);
  expect(showCameBack).toHaveBeenCalledWith('L1');
});

test('a circle invite is accepted here; the way to the chat and their profile stays', async () => {
  const acceptRequest = jest.fn(async () =>
    useCircles.setState({ requests: [] }),
  );
  useLoans.setState({ loans: [] });
  useCircles.setState({
    acceptRequest,
    requests: [{ from: 'off1wren', name: 'Wren', circleName: 'Slow Sundays' }],
  } as never);
  await show();
  await press('Accept, Slow Sundays');
  expect(acceptRequest).toHaveBeenCalledWith({
    from: 'off1wren',
    name: 'Wren',
    circleName: 'Slow Sundays',
  });
  // Still called by name, though nothing on this phone names them now.
  await press('Message Wren');
  expect(navigate).toHaveBeenCalledWith('Direct', { address: 'off1wren' });
  await press('Wren, nearby. Show profile');
  expect(navigate).toHaveBeenCalledWith('Person', { address: 'off1wren' });
});

test('an answer that fails leaves the row to try again', async () => {
  const quiet = jest.spyOn(console, 'warn').mockImplementation(() => {});
  answers.accept.mockRejectedValueOnce(new Error('no'));
  await show();
  await press('Accept, Klara and the Sun');
  expect(screen.getByText('Klara and the Sun')).toBeTruthy();
  await press('Accept, Klara and the Sun');
  expect(answers.accept).toHaveBeenCalledTimes(2);
  quiet.mockRestore();
});
