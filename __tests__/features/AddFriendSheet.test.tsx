// SPDX-License-Identifier: AGPL-3.0-or-later
/** Adding a friend, and answering a request, in the menus' look (1.2). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AddFriendSheet } from '../../src/features/me/AddFriendSheet';
import { FriendRequestSheet } from '../../src/features/me/FriendRequestSheet';
import { goTo } from '../../src/features/navigationRef';
import { emptyDraft, profileFromDraft } from '../../src/domain/profiles';
import { shareCard } from '../../src/domain/shareCard';
import { useFriends } from '../../src/stores/friends';
import { useIdentity } from '../../src/stores/identity';
import { useNearby } from '../../src/stores/nearby';
import { usePeople } from '../../src/stores/people';
import { useProfiles } from '../../src/stores/profiles';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/navigationRef', () => ({ goTo: jest.fn() }));
jest.mock('../../src/features/nearbyGate', () => ({
  ensureNearby: async () => true,
}));

const ANA = 'off1-ana';
const mine = profileFromDraft(
  { ...emptyDraft('Maya'), handle: 'maya', genres: ['Classics', 'Mystery'] },
  'p1',
  0,
);
const friend = (state: string) => ({
  address: ANA,
  profileId: 'p1',
  days: 30,
  since: 0,
  lapsesAt: Date.UTC(2027, 0, 27, 12),
  lastReviewed: 0,
  state,
  card: shareCard({ ...mine, name: 'Ana', genres: ['Poetry'] }, []),
});
const ask = jest.fn(async () => {
  useFriends.setState({ friends: [friend('pending_out')] as never });
});
const takeBack = jest.fn(async () => {});
const decline = jest.fn(async () => {});
const accept = jest.fn(async () => {
  useFriends.setState({ friends: [friend('active')] as never });
});
const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });

beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({ sync: 'on', address: 'off1-me', name: 'Maya' } as never);
  useProfiles.setState({ profiles: [mine], activeId: 'p1', versions: {} });
  usePeople.setState({ people: [{ address: ANA, name: 'Ana' }] } as never);
  useNearby.setState({ present: [ANA], lostAt: {} });
  useFriends.setState({ friends: [], ask, takeBack, decline, accept } as never);
});

test('who, then one page, then the wait, then friends', async () => {
  const onClose = jest.fn();
  await render(<AddFriendSheet visible address={null} onClose={onClose} />);
  await press('Ana');
  // What they will see and for how long are on the same page.
  expect(screen.getByText('Ana will see')).toBeTruthy();
  expect(screen.getByText('Classics, Mystery')).toBeTruthy();
  expect(screen.getByRole('radio', { name: '1 month' })).toBeChecked();
  await act(() =>
    fireEvent.press(screen.getByRole('radio', { name: '1 week' })),
  );
  await press('Ask Ana');
  expect(ask).toHaveBeenCalledWith(ANA, 'p1', 7);
  expect(screen.getByText('Waiting for Ana…')).toBeTruthy();
  await act(() =>
    useFriends.setState({ friends: [friend('active')] as never }),
  );
  expect(screen.getByText('You and Ana are friends')).toBeTruthy();
  await press('Done');
  expect(takeBack).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test('only Take it back takes it back: closing the wait leaves the request', async () => {
  await render(<AddFriendSheet visible address={ANA} onClose={jest.fn()} />);
  await press('Ask Ana');
  await act(() => fireEvent.press(screen.getByLabelText('Close')));
  expect(takeBack).not.toHaveBeenCalled();
  await press('Take it back');
  expect(takeBack).toHaveBeenCalledWith(ANA);
});

test('a no is said, not waited for', async () => {
  await render(<AddFriendSheet visible address={ANA} onClose={jest.fn()} />);
  await press('Ask Ana');
  await act(() => useFriends.setState({ friends: [] }));
  expect(screen.getByText('Ana said not now')).toBeTruthy();
});

test('nobody nearby: both codes are still offered', async () => {
  useNearby.setState({ present: [] });
  await render(<AddFriendSheet visible address={null} onClose={jest.fn()} />);
  expect(screen.getByText(/Nobody nearby yet/)).toBeTruthy();
  await press('Show my code');
  expect(goTo).toHaveBeenCalledWith('Messages', 'ScanCode', { side: 'mine' });
});

test('a request shows their card; Accept ends in friends, closing answers nothing', async () => {
  useFriends.setState({ friends: [friend('pending_in')] as never });
  await render(
    <FriendRequestSheet address={ANA} name="Ana" onClose={jest.fn()} />,
  );
  expect(screen.getByText('Would like to be friends for 1 month')).toBeTruthy();
  expect(screen.getByText('Poetry')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByLabelText('Close')));
  expect(decline).not.toHaveBeenCalled();
  await press('Accept');
  expect(accept).toHaveBeenCalledWith(ANA, 'p1');
  expect(screen.getByText('You and Ana are friends')).toBeTruthy();
});

test('Not now declines', async () => {
  useFriends.setState({ friends: [friend('pending_in')] as never });
  await render(
    <FriendRequestSheet address={ANA} name="Ana" onClose={jest.fn()} />,
  );
  await press('Not now');
  expect(decline).toHaveBeenCalledWith(ANA);
});
