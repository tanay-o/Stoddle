// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import * as RN from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { pictureOf } from '../../test-support/pictures';
import { BookCover } from '../../src/ui/BookCover';
import {
  bookShadow,
  coverShadow,
  coverSizes,
  palettes,
} from '../../src/ui/theme';

/** The shadow the cover on screen is drawn with. */
function shadowOf() {
  const cover = screen.toJSON() as unknown as { props: { style: unknown } };
  return (RN.StyleSheet.flatten(cover.props.style as RN.ViewStyle) ?? {})
    .boxShadow;
}

afterEach(() => jest.restoreAllMocks());

test.each(['light', 'dark'] as const)(
  'a book wears its shadow in %s mode (1.2)',
  async scheme => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue(scheme);
    await render(<BookCover binding="buckram" title="Dune" />);
    expect(shadowOf()).toBe(palettes[scheme].bookShade);
  },
);

test('Android keeps the shadow as a picture of its own, so no frame blurs it again', async () => {
  jest.replaceProperty(RN.Platform, 'OS', 'android');
  jest.spyOn(RN.Platform, 'Version', 'get').mockReturnValue(34 as never);
  const hidden = { includeHiddenElements: true };
  await render(<BookCover binding="buckram" title="Dune" />);
  expect(shadowOf()).toBeUndefined();
  const kept = screen.getByTestId('kept-shadow', hidden);
  expect(kept.props.renderToHardwareTextureAndroid).toBe(true);
  // The picture ends at the view's edge: it has room for the longest shadow (6 down, 16 soft).
  const { padding } = RN.StyleSheet.flatten(kept.props.style);
  expect(padding).toBeGreaterThanOrEqual(6 + 16 * 1.5);
  await screen.rerender(
    <BookCover binding="buckram" title="Dune" shadow={false} />,
  );
  expect(screen.queryByTestId('kept-shadow', hidden)).toBeNull();
});

test('a cover in flight has no shadow', async () => {
  await render(<BookCover binding="buckram" title="Dune" shadow={false} />);
  expect(shadowOf()).toBeUndefined();
});

test('Android before 9 cannot draw it, so it keeps the older shadow', () => {
  const { light } = palettes;
  expect(bookShadow(light, 'android', 27)).toBe(coverShadow);
  expect(bookShadow(light, 'android', 28)).toEqual({
    boxShadow: light.bookShade,
  });
  expect(bookShadow(light, 'ios', '17.0')).toEqual({
    boxShadow: light.bookShade,
  });
});

test('a cloth cover with no picture counts as drawn at once', async () => {
  const onLoad = jest.fn();
  await render(<BookCover binding="buckram" title="Dune" onLoad={onLoad} />);
  expect(onLoad).toHaveBeenCalledTimes(1);
});

test('a cover with a picture counts as drawn once the picture loads', async () => {
  const onLoad = jest.fn();
  await render(
    <BookCover
      binding="buckram"
      image="data:image/png;base64,AA"
      onLoad={onLoad}
    />,
  );
  expect(onLoad).not.toHaveBeenCalled();
  await fireEvent(
    screen.getByTestId('cover-image', { includeHiddenElements: true }),
    'load',
  );
  expect(onLoad).toHaveBeenCalledTimes(1);
});

test('a picture that fails still counts, so it never holds the launch', async () => {
  const onLoad = jest.fn();
  await render(
    <BookCover
      binding="buckram"
      image="data:image/png;base64,AA"
      onLoad={onLoad}
    />,
  );
  await fireEvent(
    screen.getByTestId('cover-image', { includeHiddenElements: true }),
    'error',
  );
  expect(onLoad).toHaveBeenCalledTimes(1);
});

describe('a book of its own shape (2026-12-31)', () => {
  const sizeOf = () => {
    const { width, height } =
      RN.StyleSheet.flatten(
        screen.getByTestId('cover-image', { includeHiddenElements: true }).props
          .style as RN.ViewStyle,
      ) ?? {};
    return { width, height };
  };
  const rootOf = () => {
    const root = screen.toJSON() as unknown as { props: { style: unknown } };
    return RN.StyleSheet.flatten(root.props.style as RN.ViewStyle);
  };
  const square = pictureOf(100, 100);

  test('its cover is whole, not cut to the usual shape', async () => {
    await render(<BookCover binding="buckram" size="title" image={square} />);
    expect(sizeOf()).toEqual({ width: 104, height: 104 });
  });

  test('in a list it is whole inside the usual room, so the words stay in line', async () => {
    await render(<BookCover binding="buckram" size="list" image={square} />);
    expect(sizeOf()).toEqual({ width: 56, height: 56 });
    expect(rootOf()).toMatchObject(coverSizes.list);
  });

  test('a larger book is larger on a shelf, and not in a list', async () => {
    const printed = { height: 29, width: null, thickness: null };
    const image = pictureOf(70, 100);
    const view = await render(
      <BookCover
        binding="buckram"
        size="title"
        image={image}
        printed={printed}
      />,
    );
    expect(sizeOf().height).toBe(122);
    await view.rerender(
      <BookCover
        binding="buckram"
        size="row"
        image={image}
        printed={printed}
      />,
    );
    expect(sizeOf().height).toBe(48);
  });

  test('cloth keeps the usual shape', async () => {
    await render(<BookCover binding="buckram" size="title" title="Dune" />);
    expect(rootOf()).toMatchObject(coverSizes.title);
  });
});
