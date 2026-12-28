// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Person } from '../../src/domain/people';
import { NewMessageScreen } from '../../src/features/messages/NewMessageScreen';
import { goTo } from '../../src/features/navigationRef';
import { useDirect } from '../../src/stores/direct';
import { useEvents } from '../../src/stores/events';
import { useFriends } from '../../src/stores/friends';
import { useHello } from '../../src/stores/hello';
import { useIdentity } from '../../src/stores/identity';
import { useNearby } from '../../src/stores/nearby';
import { usePeople } from '../../src/stores/people';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/navigationRef', () => ({ goTo: jest.fn() }));

const navigate = jest.fn();
const replace = jest.fn();
const setOptions = jest.fn();
const getParent = jest.fn(() => ({ setOptions: jest.fn() }));

const person = (address: string, over: Partial<Person> = {}): Person => ({
  address,
  name: null,
  look: { symbol: null, colour: null },
  about: '',
  firstSeen: 100,
  lastNear: null,
  nearCount: 0,
  lastMessage: null,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({ sync: 'on', address: 'off1me' } as never);
  useNearby.setState({ present: ['off1zoe'], lostAt: {} });
  useDirect.setState({ inbox: [], blocked: [] });
  useFriends.setState({ friends: [], reviewDue: 0 });
  useHello.setState({ visible: false } as never);
  usePeople.setState({
    loaded: true,
    people: [
      person('off1zoe', { name: 'Zoe', lastNear: Date.now() }),
      person('off1ada', { name: 'Ada', lastMessage: 500 }),
    ],
  });
  useEvents.setState({ byCircle: {} } as never);
});

const renderScreen = (params?: { show?: 'nearby' }) =>
  render(
    <NewMessageScreen
      navigation={{ navigate, replace, setOptions, getParent } as any}
      route={{ params } as any}
    />,
  );

test('lists sections from contactSections', async () => {
  await renderScreen();
  expect(screen.getAllByText('Nearby now').length).toBeGreaterThan(0);
  expect(screen.getByText('Met before')).toBeTruthy();
  expect(screen.getByText('Zoe')).toBeTruthy();
  expect(screen.getByText('Ada')).toBeTruthy();
});

test('starts on Nearby when show is nearby', async () => {
  await renderScreen({ show: 'nearby' });
  expect(screen.getByText('Zoe')).toBeTruthy();
  expect(screen.queryByText('Ada')).toBeNull();
});

test('tapping a row replaces with Direct', async () => {
  await renderScreen();
  await act(() => fireEvent.press(screen.getByText('Ada')));
  expect(replace).toHaveBeenCalledWith('Direct', { address: 'off1ada' });
});

test('ⓘ opens Person', async () => {
  await renderScreen();
  await act(() => fireEvent.press(screen.getByLabelText('About Ada')));
  expect(navigate).toHaveBeenCalledWith('Person', { address: 'off1ada' });
});

test('Add friend and Scan a code rows', async () => {
  await renderScreen();
  await act(() => fireEvent.press(screen.getByText('Scan a code')));
  expect(navigate).toHaveBeenCalledWith('ScanCode');
  await act(() => fireEvent.press(screen.getByText('Add friend')));
  expect(screen.getByText('Add a friend')).toBeTruthy();
});

test('To: field filters', async () => {
  await renderScreen();
  await act(() => fireEvent.changeText(screen.getByLabelText('To'), 'ada'));
  expect(screen.queryByText('Zoe')).toBeNull();
  expect(screen.getByText('Ada')).toBeTruthy();
});

test('Nearby empty shows "Nobody nearby just now." and, with Visible nearby off, "Let nearby phones see your name"', async () => {
  useNearby.setState({ present: [], lostAt: {} });
  usePeople.setState({ people: [person('off1ada', { name: 'Ada' })] });
  await renderScreen({ show: 'nearby' });
  expect(screen.getByText(/^Nobody nearby just now\./)).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByText('Let nearby phones see your name')),
  );
  expect(goTo).toHaveBeenCalledWith('Me', 'Privacy');
});
