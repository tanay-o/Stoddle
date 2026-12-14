// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { bindingForSeed } from '../../src/domain/bindings';
import { Avatar } from '../../src/ui/Avatar';
import { bindings } from '../../src/ui/theme';

const hidden = { includeHiddenElements: true };
const background = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style)
    .backgroundColor;

test('with no look, the initials sit on the colour hashed from the seed', async () => {
  await render(<Avatar name="Ada Lovelace" seed="off1ada" />);
  expect(screen.getByText('AL', hidden)).toBeTruthy();
  expect(background('avatar')).toBe(bindings[bindingForSeed('off1ada')].light);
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
  expect(background('avatar')).toBe(bindings.moss.light);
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
  expect(background('avatar')).toBe(bindings.plum.light);
});

test('a photo wins over the look', async () => {
  await render(
    <Avatar
      name="Ada Lovelace"
      seed="off1ada"
      look={{ symbol: 'moon', colour: 'moss' }}
      photo="data:image/jpeg;base64,AAAA"
    />,
  );
  const image = screen.getByTestId('avatar-photo', hidden);
  expect(image.props.source).toEqual({ uri: 'data:image/jpeg;base64,AAAA' });
  expect(screen.queryByTestId('avatar-symbol-moon', hidden)).toBeNull();
});
