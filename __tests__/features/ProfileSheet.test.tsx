// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DEFAULT_SHARES } from '../../src/domain/profiles';
import type { ReaderProfile } from '../../src/domain/profiles';
import type { ShareCard } from '../../src/domain/shareCard';
import { ProfileSheet } from '../../src/features/people/ProfileSheet';
import { openProfile } from '../../src/features/people/openProfile';
import * as nav from '../../src/features/navigationRef';
import { useCircle } from '../../src/stores/circle';
import { useEvents } from '../../src/stores/events';
import { useFriends } from '../../src/stores/friends';
import { useIdentity } from '../../src/stores/identity';
import { useNearby } from '../../src/stores/nearby';
import { usePeople } from '../../src/stores/people';
import { useProfileSheet } from '../../src/stores/profileSheet';
import { useProfiles } from '../../src/stores/profiles';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const goTo = jest.spyOn(nav, 'goTo').mockImplementation(() => {});

const meta = (title: string) => ({
  title,
  author: 'A',
  totalPages: 400,
  wordsPerPage: 250,
  startDate: '2026-11-01',
  targetFinish: '2026-12-31',
});

const myProfile = (patch: Partial<ReaderProfile> = {}): ReaderProfile => ({
  id: 'p1',
  label: 'Personal',
  name: 'Me',
  handle: 'me',
  about: '',
  picture: 'initials',
  symbol: null,
  colour: 'buckram',
  genres: ['Fantasy'],
  formats: [],
  pace: null,
  languages: [],
  interests: [],
  favourites: [],
  shares: { ...DEFAULT_SHARES },
  createdAt: 1,
  ...patch,
});

const annaCard = (patch: Partial<ShareCard> = {}): ShareCard => ({
  name: 'Anna Petrova',
  handle: 'anna_p',
  symbol: 'moon',
  colour: 'moss',
  about: 'Slow reader, loves Russian novels',
  genres: ['Fantasy'],
  formats: ['print'],
  pace: 'monthly',
  languages: ['English'],
  interests: ['Music'],
  favourites: [{ title: 'Anna Karenina', author: 'Tolstoy' }],
  pastNames: [],
  ...patch,
});

beforeEach(() => {
  goTo.mockClear();
  useProfileSheet.getState().close();
  useIdentity.setState({ address: 'off1me' } as any);
  usePeople.setState({ people: [] } as any);
  useEvents.setState({ byCircle: {} } as any);
  useFriends.setState({ friends: [], reviewDue: 0 });
  useNearby.setState({ present: [], lostAt: {} } as any);
  useProfiles.setState({
    profiles: [myProfile()],
    activeId: 'p1',
    versions: {},
    loaded: true,
    dismissed: [],
  });
  useCircle.setState({
    circleId: 'c1',
    name: 'Sunday Readers',
    books: [
      { id: 'main', book: meta('War and Peace'), binding: 'moss', addedAt: 0 },
      { id: 'b2', book: meta('Middlemarch'), binding: 'moss', addedAt: 1 },
    ],
    covers: {},
    members: [
      {
        address: 'off1anna',
        name: 'Anna Petrova',
        about: 'Slow reader, loves Russian novels',
        look: { symbol: 'moon', colour: 'moss' },
        card: annaCard(),
        role: 'member',
        hidden: false,
        updatedAt: null,
      },
    ],
    reading: {
      off1anna: {
        bookIds: ['main'],
        pages: { main: 120 },
        lastEnded: { main: Date.now() },
      },
    },
  } as any);
});

test('opened in a circle: picture, name, About and what they read there', async () => {
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1anna', 'c1'));
  expect(screen.getAllByText('Anna Petrova').length).toBeGreaterThan(0);
  expect(screen.getByText('Slow reader, loves Russian novels')).toBeTruthy();
  expect(
    screen.getByTestId('avatar-symbol-moon', { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(screen.getByText('Reading in Sunday Readers')).toBeTruthy();
  expect(screen.getByText('War and Peace')).toBeTruthy();
  expect(screen.getByText('p. 120 · Today')).toBeTruthy();
  expect(screen.queryByText('Middlemarch')).toBeNull();
});

test('opened outside a circle: no reading section', async () => {
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1anna', null));
  expect(screen.queryByText('Reading in Sunday Readers')).toBeNull();
});

test('View profile goes to their Person screen and closes', async () => {
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1anna', 'c1'));
  await fireEvent.press(screen.getByText('View profile'));
  expect(goTo).toHaveBeenCalledWith('Messages', 'Person', {
    address: 'off1anna',
  });
  expect(useProfileSheet.getState().address).toBeNull();
});

test('my own picture opens Me, not the sheet', async () => {
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1me', 'c1'));
  expect(goTo).toHaveBeenCalledWith('Me', 'MeHome');
  expect(useProfileSheet.getState().address).toBeNull();
});

test('Message opens a conversation with them and closes', async () => {
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1anna', 'c1'));
  await fireEvent.press(screen.getByRole('button', { name: 'Message' }));
  expect(goTo).toHaveBeenCalledWith('Messages', 'Direct', {
    address: 'off1anna',
  });
});

test('shows @handle, In common, Reads, Also known as with until date, and hides empty sections', async () => {
  const pastUntil = Date.UTC(2026, 9, 15, 12);
  useCircle.setState(state => ({
    ...state,
    members: [
      {
        ...state.members[0],
        card: annaCard({ pastNames: [{ name: 'Anya', until: pastUntil }] }),
      },
    ],
  }));
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1anna', 'c1'));
  expect(screen.getByText('@anna_p')).toBeTruthy();
  expect(screen.getByText('In common')).toBeTruthy();
  expect(screen.getByText('Reads')).toBeTruthy();
  expect(screen.getAllByText('Fantasy').length).toBeGreaterThan(0);
  expect(screen.getByText('Also known as')).toBeTruthy();
  expect(screen.getByText(/Anya.*2026/)).toBeTruthy();

  await act(async () => {
    useCircle.setState(state => ({
      ...state,
      members: [
        {
          ...state.members[0],
          card: annaCard({
            genres: [],
            formats: [],
            pace: null,
            languages: [],
            interests: [],
            favourites: [],
          }),
        },
      ],
    }));
  });
  expect(screen.queryByText('Reads')).toBeNull();
  expect(screen.queryByText('In common')).toBeNull();
});

test('friend button shows Add friend, Waiting…, Friends · lapseLabel, and Renew', async () => {
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1anna', 'c1'));
  expect(screen.getByText('Add friend')).toBeTruthy();

  await act(async () => {
    useFriends.setState({
      friends: [
        {
          address: 'off1anna',
          profileId: 'p1',
          days: 30,
          since: 1,
          lapsesAt: 9999999999999,
          lastReviewed: 1,
          state: 'pending_out',
          card: null,
        },
      ],
    });
  });
  expect(screen.getByText('Waiting…')).toBeTruthy();

  await act(async () => {
    useFriends.setState({
      friends: [
        {
          address: 'off1anna',
          profileId: 'p1',
          days: 30,
          since: Date.now(),
          lapsesAt: Date.now() + 10 * 86_400_000,
          lastReviewed: Date.now(),
          state: 'active',
          card: annaCard(),
        },
      ],
    });
  });
  expect(screen.getByText(/Friends · /)).toBeTruthy();

  await act(async () => {
    useFriends.setState({
      friends: [
        {
          address: 'off1anna',
          profileId: 'p1',
          days: 1,
          since: 1,
          lapsesAt: 2,
          lastReviewed: 1,
          state: 'lapsed',
          card: annaCard(),
        },
      ],
    });
  });
  expect(screen.getByText('Renew')).toBeTruthy();
  expect(
    screen.getByText("You can renew when you're near each other."),
  ).toBeTruthy();
});

test('tapping Add friend closes the profile sheet and opens AddFriendSheet', async () => {
  await render(<ProfileSheet />);
  await act(async () => openProfile('off1anna', 'c1'));
  await act(async () => {
    fireEvent.press(screen.getByText('Add friend'));
  });
  expect(useProfileSheet.getState().address).toBeNull();
  expect(screen.getByText('Before you connect')).toBeTruthy();
});
