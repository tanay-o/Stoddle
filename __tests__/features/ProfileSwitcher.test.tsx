// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DEFAULT_SHARES } from '../../src/domain/profiles';
import type { ReaderProfile } from '../../src/domain/profiles';
import { ProfileSwitcher } from '../../src/features/me/ProfileSwitcher';

const profile = (id: string, label: string): ReaderProfile => ({
  id, label, name: 'Ana', handle: id, about: '', picture: 'initials', symbol: null,
  colour: 'plum', genres: [], formats: [], pace: null, languages: [], interests: [],
  favourites: [], shares: { ...DEFAULT_SHARES }, createdAt: 1,
});

test('tapping a profile chooses it; the active one is selected', async () => {
  const onSelect = jest.fn();
  await render(
    <ProfileSwitcher
      profiles={[profile('a', 'Personal'), profile('b', 'Gym')]}
      activeId="a"
      onSelect={onSelect}
      onAdd={() => {}}
    />,
  );
  expect(screen.getByLabelText('Personal')).toBeSelected();
  await act(() => fireEvent.press(screen.getByLabelText('Gym')));
  expect(onSelect).toHaveBeenCalledWith('b');
  expect(screen.getByLabelText('New profile')).toBeTruthy();
});

test('no add button at five', async () => {
  const five = ['a', 'b', 'c', 'd', 'e'].map(id => profile(id, id.toUpperCase()));
  await render(
    <ProfileSwitcher profiles={five} activeId="a" onSelect={() => {}} onAdd={() => {}} />,
  );
  expect(screen.queryByLabelText('New profile')).toBeNull();
});
