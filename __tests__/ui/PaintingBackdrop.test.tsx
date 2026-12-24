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

test('behind Reading now it lies under a wash, crisp to both sides, its foot cut along the bend', async () => {
  await drawn({ foot: { rise: 15, dip: 10 } });
  expect(screen.getByTestId('painting-wash', hidden)).toBeTruthy();
  // The page's paper covers everything below the bend: 15 up from the foot at the sides.
  expect(screen.getByTestId('painting-foot', hidden).props.d).toMatch(
    /^M0 385 Q 200 405 400 385 L 400 404 L 0 404 Z$/,
  );
  // No fades: nothing in it is a gradient.
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/gradient/i);
});

test('elsewhere, no wash and no cut', async () => {
  await drawn({});
  expect(screen.queryByTestId('painting-wash', hidden)).toBeNull();
  expect(screen.queryByTestId('painting-foot', hidden)).toBeNull();
});

test('a painting this version lacks draws nothing', async () => {
  await render(
    <PaintingBackdrop id={99} focus={{ x: 0.5, y: 0.5 }} testID="backdrop" />,
  );
  expect(screen.queryByTestId('backdrop', hidden)).toBeNull();
});
