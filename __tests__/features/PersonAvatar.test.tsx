// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { PersonAvatar } from '../../src/features/PersonAvatar';
import { useCircle } from '../../src/stores/circle';
import { useIdentity } from '../../src/stores/identity';
import { usePeople } from '../../src/stores/people';

const PHOTO = 'data:image/jpeg;base64,AAAA';

beforeEach(() => {
  useIdentity.setState({
    address: 'off1me',
    name: 'Me',
    picture: 'photo',
    symbol: 'moon',
    colour: 'moss',
    photo: PHOTO,
  } as any);
  useCircle.setState({
    members: [
      {
        address: 'off1anna',
        name: 'Anna',
        about: '',
        look: { symbol: 'rocket', colour: 'moss' },
        role: 'member',
        hidden: false,
        updatedAt: null,
      },
    ],
  } as any);
  usePeople.setState({
    people: [
      {
        address: 'off1zoe',
        name: 'Zoe',
        look: { symbol: 'blossom', colour: null },
        about: '',
        firstSeen: 1,
        lastNear: null,
        nearCount: 0,
        lastMessage: null,
      },
    ],
  } as any);
});

test("a circle member's symbol comes from the circle", async () => {
  await render(<PersonAvatar address="off1anna" name="Anna" />);
  expect(
    screen.getByTestId('avatar-symbol-rocket', { includeHiddenElements: true }),
  ).toBeTruthy();
});

test('someone in People shows their symbol outside a circle', async () => {
  await render(<PersonAvatar address="off1zoe" name="Zoe" />);
  expect(
    screen.getByTestId('avatar-symbol-blossom', { includeHiddenElements: true }),
  ).toBeTruthy();
});

test('someone unknown shows initials', async () => {
  await render(<PersonAvatar address="off1nobody" name="Nobody" />);
  expect(screen.getByText('N', { includeHiddenElements: true })).toBeTruthy();
});

test('only my own avatar can show the photo', async () => {
  await render(<PersonAvatar address="off1me" name="Me" />);
  expect(
    screen.getByTestId('avatar-photo', { includeHiddenElements: true }),
  ).toBeTruthy();
  useIdentity.setState({ picture: 'symbol' } as any);
  await render(<PersonAvatar address="off1me" name="Me" />);
  expect(
    screen.getByTestId('avatar-symbol-moon', { includeHiddenElements: true }),
  ).toBeTruthy();
});
