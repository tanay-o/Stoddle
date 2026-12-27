// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';

import { DialMistLabel } from '../../src/features/DialMistLabel';

async function placed(pageIn: number, progress: number, up = 0, amount = 1) {
  const [mist, page, fan, lift] = [amount, pageIn, progress, up].map(value =>
    makeMutable(value),
  );
  await render(
    <DialMistLabel
      amount={mist}
      closed={100}
      overGems={180}
      open={300}
      lift={74}
      pageIn={page}
      progress={fan}
      up={lift}
    >
      <Text>Why</Text>
    </DialMistLabel>,
  );
  const style: any = StyleSheet.flatten(
    screen.getByTestId('dial-mist-label', { includeHiddenElements: true }).props
      .style,
  );
  return { up: -style.transform[0].translateY, opacity: style.opacity };
}

test('it stands on the dial, over the screen’s own gems, then over the open dial’s name', async () => {
  expect((await placed(0, 0)).up).toBe(100);
  expect((await placed(1, 0)).up).toBe(180);
  expect((await placed(1, 1)).up).toBe(300);
  expect((await placed(1, 1, 1)).up).toBe(374);
});

test('it goes up with the tabs as they leave the dial', async () => {
  expect((await placed(1, 0.5)).up).toBe(240);
});

test('it fades with the mist', async () => {
  expect((await placed(1, 0)).opacity).toBe(1);
  expect((await placed(1, 0, 0, 0.3)).opacity).toBe(0);
});
