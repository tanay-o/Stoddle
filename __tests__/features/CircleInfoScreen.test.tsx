// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DEFAULT_SHARES } from '../../src/domain/profiles';
import type { ReaderProfile } from '../../src/domain/profiles';
import { CircleScreen } from '../../src/features/circle/CircleScreen';
import { useCircle } from '../../src/stores/circle';
import { useCirclePhotos } from '../../src/stores/circlePhotos';
import { useCircles } from '../../src/stores/circles';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useProfiles } from '../../src/stores/profiles';
import * as profileSync from '../../src/stores/profileSync';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigation = {
  setOptions: jest.fn(),
  navigate: jest.fn(),
} as any;
const route = {} as any;

const makeProfile = (
  id: string,
  label: string,
  colour: ReaderProfile['colour'],
): ReaderProfile => ({
  id,
  label,
  name: 'Ana',
  handle: `${label.toLowerCase()}_ana`,
  about: '',
  picture: 'initials',
  symbol: null,
  colour,
  genres: [],
  formats: [],
  pace: null,
  languages: [],
  interests: [],
  favourites: [],
  shares: { ...DEFAULT_SHARES },
  createdAt: 1,
});

beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({ address: 'off1me' } as any);
  useCirclePhotos.setState({
    circle: 'c1',
    copies: {},
    kept: {},
    load: async () => {},
  });
  useCircles.setState({ activeCircleId: 'c1', alarms: {} } as any);
  useLibrary.setState({ links: [], books: [] } as any);
  useCircle.setState({
    circleId: 'c1',
    name: 'Sunday Readers',
    books: [],
    reading: {},
    bookId: null,
    book: null,
    binding: null,
    covers: {},
    coversWanted: [],
    members: [],
    myRole: 'member',
    isLastAdmin: false,
  } as any);
});

test('with one profile, Shown as is hidden', async () => {
  const p1 = makeProfile('p1', 'Personal', 'buckram');
  useProfiles.setState({
    profiles: [p1],
    activeId: 'p1',
    forCircle: jest.fn(async () => p1),
  } as any);
  await render(<CircleScreen navigation={navigation} route={route} />);
  expect(screen.queryByText('Shown as')).toBeNull();
});

test('with multiple profiles, Shown as shows the circle profile and picks another', async () => {
  const p1 = makeProfile('p1', 'Personal', 'buckram');
  const p2 = makeProfile('p2', 'Climbing', 'moss');
  const spy = jest
    .spyOn(profileSync, 'chooseCircleProfile')
    .mockResolvedValue(undefined);
  useProfiles.setState({
    profiles: [p1, p2],
    activeId: 'p1',
    forCircle: jest.fn(async () => p1),
  } as any);
  await render(<CircleScreen navigation={navigation} route={route} />);
  expect(screen.getByText('Shown as')).toBeTruthy();
  expect(screen.getByText('This circle sees Personal.')).toBeTruthy();

  await act(() => fireEvent.press(screen.getByText('Shown as')));
  await act(() => fireEvent.press(screen.getByText('Climbing')));
  expect(spy).toHaveBeenCalledWith('c1', 'p2');
  expect(screen.getByText('This circle sees Climbing.')).toBeTruthy();
  spy.mockRestore();
});

test('an admin picks the circle painting; a member sees its name (0.11.0)', async () => {
  const p1 = makeProfile('p1', 'Personal', 'buckram');
  useProfiles.setState({
    profiles: [p1],
    activeId: 'p1',
    forCircle: jest.fn(async () => p1),
  } as any);
  const setBackground = jest.fn(async () => {});
  useCircle.setState({
    myRole: 'admin',
    background: null,
    setBackground,
  } as any);
  await render(<CircleScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.press(
      screen.getByRole('radio', { name: 'Piazza San Marco, Canaletto' }),
    ),
  );
  expect(setBackground).toHaveBeenCalledWith(7);
});

test('a member sees which painting the circle wears, and cannot change it', async () => {
  const p1 = makeProfile('p1', 'Personal', 'buckram');
  useProfiles.setState({
    profiles: [p1],
    activeId: 'p1',
    forCircle: jest.fn(async () => p1),
  } as any);
  useCircle.setState({ myRole: 'member', background: 7 } as any);
  await render(<CircleScreen navigation={navigation} route={route} />);
  expect(screen.getByText('Piazza San Marco')).toBeTruthy();
  expect(screen.queryByTestId('background-picker')).toBeNull();
});

test("what members shared about the circle's book shows, with who shared it", async () => {
  const p1 = makeProfile('p1', 'Personal', 'buckram');
  useProfiles.setState({
    profiles: [p1],
    activeId: 'p1',
    forCircle: jest.fn(async () => p1),
  } as any);
  useCircle.setState({
    bookId: 'main',
    members: [{ address: 'off1bo', name: 'Bo', role: 'member' }],
    shared: [
      {
        key: 'quote.s1',
        by: 'off1bo',
        book: 'main',
        kind: 'quote',
        text: 'Fear is the mind-killer.',
        page: 8,
        at: 1,
      },
      {
        key: 'thought.s2',
        by: 'off1gone',
        book: 'main',
        kind: 'thought',
        text: 'Slow start.',
        at: 2,
      },
      {
        key: 'quote.s3',
        by: 'off1bo',
        book: 'other',
        kind: 'quote',
        text: 'Elsewhere',
        at: 3,
      },
    ],
  } as any);
  await render(<CircleScreen navigation={navigation} route={route} />);
  expect(screen.getByText('Shared with the circle')).toBeTruthy();
  expect(screen.getByText('“Fear is the mind-killer.”')).toBeTruthy();
  expect(screen.getByText('Bo · p. 8')).toBeTruthy();
  expect(screen.getByText('Slow start.')).toBeTruthy();
  expect(screen.queryByText('“Elsewhere”')).toBeNull();
});

test('a copy an admin shares has its own row, which opens it (2026-12-30)', async () => {
  useCircle.setState({
    bookId: 'main',
    members: [{ address: 'off1asha', name: 'Asha' }],
  } as any);
  useCirclePhotos.setState({
    copies: { main: { by: 'off1asha', at: 1, of: 'x', sides: {} } },
  });
  await render(<CircleScreen navigation={navigation} route={route} />);
  await act(async () => fireEvent.press(screen.getByText("Asha's copy of this book")));
  expect(navigation.navigate).toHaveBeenCalledWith('CircleCopy', {
    bookId: 'main',
  });
});
