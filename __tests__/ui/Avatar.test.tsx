// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { bindingForSeed } from '../../src/domain/bindings';
import { Avatar } from '../../src/ui/Avatar';
import { bindings, pictureColours } from '../../src/ui/theme';

const hidden = { includeHiddenElements: true };
const background = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style)
    .backgroundColor;

test('with no look, the initials sit on the colour hashed from the seed', async () => {
  await render(<Avatar name="Ada Lovelace" seed="off1ada" />);
  expect(screen.getByText('AL', hidden)).toBeTruthy();
  expect(background('avatar')).toBe(
    pictureColours[bindingForSeed('off1ada')].fill,
  );
});

test('a look draws its symbol on its colour, in place of the initials', async () => {
  await render(
    <Avatar
      name="Ada Lovelace"
      seed="off1ada"
      look={{ symbol: 'moon', colour: 'moss' }}
    />,
  );
  expect(screen.getByTestId('avatar-symbol-moon', hidden)).toBeTruthy();
  expect(screen.queryByText('AL', hidden)).toBeNull();
  expect(background('avatar')).toBe(pictureColours.moss.fill);
});

test('a colour without a symbol keeps the initials on that colour', async () => {
  await render(
    <Avatar
      name="Ada Lovelace"
      seed="off1ada"
      look={{ symbol: null, colour: 'plum' }}
    />,
  );
  expect(screen.getByText('AL', hidden)).toBeTruthy();
  expect(background('avatar')).toBe(pictureColours.plum.fill);
});

test('a circle’s picture keeps its cloth', async () => {
  await render(
    <Avatar
      name="Sunday Readers"
      seed="c1"
      shape="rounded"
      look={{ symbol: null, colour: 'plum' }}
    />,
  );
  expect(background('avatar')).toBe(bindings.plum.light);
});
