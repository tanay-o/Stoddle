// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import { DEFAULT_SHARES } from '../../src/domain/profiles';
import type { ReaderProfile } from '../../src/domain/profiles';
import { MeProfileIcon } from '../../src/features/MeProfileIcon';
import { AppearanceScreen } from '../../src/features/me/AppearanceScreen';
import { useProfiles } from '../../src/stores/profiles';
import { pictureColours } from '../../src/ui/theme';

const hidden = { includeHiddenElements: true };
const update = jest.fn(async () => {});

const profile = (
  id: string,
  label: string,
  colour: ReaderProfile['colour'],
  symbol: ReaderProfile['symbol'] = null,
): ReaderProfile => ({
  id,
  label,
  name: 'Ana Reader',
  handle: `${label.toLowerCase()}_ana`,
  about: '',
  picture: symbol ? 'symbol' : 'initials',
  symbol,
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

function onProfiles(profiles: ReaderProfile[], activeId: string) {
  useProfiles.setState({
    profiles,
    activeId,
    loaded: true,
    update,
  } as any);
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('a profile’s colour is not picked on Appearance: it is the picture’s alone', async () => {
  onProfiles([profile('p1', 'Personal', 'plum')], 'p1');
  await render(
    <AppearanceScreen
      navigation={{ navigate: jest.fn() } as any}
      route={{} as any}
    />,
  );
  // Sky is the name of a theme too.
  const labels = Object.values(pictureColours).map(({ label }) => label);
  for (const label of labels.filter(each => each !== 'Sky'))
    expect(screen.queryByRole('radio', { name: label })).toBeNull();
  expect(update).not.toHaveBeenCalled();
});

test('the dial shows Me as the profile you are on: its emoji on its colour', async () => {
  onProfiles([profile('p1', 'Personal', 'plum', 'owl')], 'p1');
  await render(<MeProfileIcon color="#000" size={24} focused play={0} />);
  expect(screen.getByText('🦉', hidden)).toBeTruthy();
  expect(screen.getByTestId('dial-me-profile', hidden)).toHaveStyle({
    backgroundColor: pictureColours.plum.fill,
  });
});

test('with no emoji, the initials; before profiles load, the plain Me icon', async () => {
  onProfiles([profile('p1', 'Personal', 'plum')], 'p1');
  await render(<MeProfileIcon color="#000" size={24} focused play={0} />);
  expect(screen.getByText('AR', hidden)).toBeTruthy();

  await act(() => useProfiles.setState({ loaded: false } as any));
  await render(<MeProfileIcon color="#000" size={24} focused play={0} />);
  expect(screen.queryByTestId('dial-me-profile', hidden)).toBeNull();
});
