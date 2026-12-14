// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { PaintingBackdrop } from '../../src/ui/PaintingBackdrop';

const hidden = { includeHiddenElements: true };
const layout = (width: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height } },
});

async function drawn(
  props: Partial<React.ComponentProps<typeof PaintingBackdrop>>,
) {
  await render(
    <PaintingBackdrop
      id={1}
      focus={{ x: 0.5, y: 0.5 }}
      testID="backdrop"
      {...props}
    />,
  );
  await act(() =>
    fireEvent(
      screen.getByTestId('backdrop', hidden),
      'layout',
      layout(400, 400),
    ),
  );
  return screen.getByTestId('painting-image', hidden);
}

test('the painting is sharp and placed on its focus', async () => {
  const image = await drawn({ focus: { x: 0, y: 0.5 } });
  expect(image.props.blurRadius).toBeUndefined();
  // Painting 1 is 1000 × 809: drawn 494 wide over a 400 band, held at its left edge.
  const style = StyleSheet.flatten(image.props.style);
  expect(style).toMatchObject({ left: 0, top: 0, height: 400 });
  expect(style.width).toBeCloseTo(494.4, 0);
});

test('feathered, it lies under a wash that fades at its sides and foot', async () => {
  await drawn({ feather: true });
  expect(screen.getByTestId('painting-feather', hidden)).toBeTruthy();
});

test('without feather, no wash', async () => {
  await drawn({});
  expect(screen.queryByTestId('painting-feather', hidden)).toBeNull();
});

test('a painting this version lacks draws nothing', async () => {
  await render(
    <PaintingBackdrop id={99} focus={{ x: 0.5, y: 0.5 }} testID="backdrop" />,
  );
  expect(screen.queryByTestId('backdrop', hidden)).toBeNull();
});
