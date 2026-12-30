// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { CarouselItem } from '../../src/domain/unlocks';
import { pictureOf } from '../../test-support/pictures';
import { CARD } from '../../src/features/log/coverCard';
import {
  EditionCarousel,
  copySpot,
  stackSpot,
} from '../../src/features/log/EditionCarousel';

const cover = (key: string, current = false): CarouselItem => ({
  kind: 'cover',
  key,
  image: `data:image/jpeg;base64,/9j/${key}`,
  coverId: null,
  current,
});
const [X, Y, WORN] = [cover('x'), cover('y'), cover('a', true)];

const onIndex = jest.fn();
const onPlus = jest.fn();
const onUse = jest.fn();
const onHowToEarn = jest.fn();

const Covers = ({
  items,
  balance = 40,
  canOpen = true,
}: {
  items: CarouselItem[];
  balance?: number;
  canOpen?: boolean;
}) => (
  <GestureHandlerRootView>
    <EditionCarousel
      title="Dune"
      binding="oxblood"
      items={items}
      canOpen={canOpen}
      balance={balance}
      onHowToEarn={onHowToEarn}
      onPlus={onPlus}
      onOpen={() => {}}
      onHold={() => {}}
      onIndex={onIndex}
      linesOf={item => ({ name: `Edition ${item.key}`, opened: 'Opened' })}
      onUse={onUse}
      in3D={flat => <View testID="book-3d">{flat}</View>}
    />
  </GestureHandlerRootView>
);

const styleOf = (key: string) =>
  StyleSheet.flatten(screen.getByTestId(`edition-${key}`).props.style);
const tapStack = () =>
  act(() => fireEvent.press(screen.getByTestId('cover-stack')));
const turn = (actionName: string) =>
  act(() =>
    fireEvent(screen.getByLabelText('Covers of Dune'), 'accessibilityAction', {
      nativeEvent: { actionName },
    }),
  );

beforeEach(() => jest.clearAllMocks());

test('the worn cover is in the middle, the others a small stack behind it, counted', async () => {
  await render(<Covers items={[X, Y, WORN]} />);
  expect(screen.getByText('2 covers')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  expect(styleOf('a').zIndex).toBeGreaterThan(styleOf('y').zIndex as number);
  expect(styleOf('y').zIndex).toBeGreaterThan(styleOf('x').zIndex as number);
  expect(styleOf('a').elevation).toBeGreaterThan(
    styleOf('y').elevation as number,
  );
  const scaleOf = (key: string) =>
    (styleOf(key).transform as { scale?: number }[]).find(t => t.scale)!.scale!;
  expect(scaleOf('a')).toBe(1);
  expect(scaleOf('y')).toBeLessThan(0.4);
});

test('one other cover is said in the singular; none leaves only the plus', async () => {
  const view = await render(<Covers items={[X, WORN]} />);
  expect(screen.getByText('1 cover')).toBeTruthy();
  await act(() => view.rerender(<Covers items={[WORN]} />));
  expect(screen.queryByTestId('cover-stack')).toBeNull();
  expect(screen.getByTestId('cover-plus')).toBeTruthy();
});

test('a tap on the stack opens it out at the top cover, which can go on the book', async () => {
  await render(<Covers items={[X, Y, WORN]} />);
  await tapStack();
  expect(onIndex).toHaveBeenLastCalledWith(1);
  expect(screen.getByText('Edition y')).toBeTruthy();
  await turn('decrement');
  expect(screen.getByText('Edition x')).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Use this cover' })),
  );
  expect(onUse).toHaveBeenCalledWith(X);
});

test('turned back to the worn cover it is a stack again', async () => {
  await render(<Covers items={[X, WORN]} />);
  await tapStack();
  await turn('increment');
  expect(onIndex).toHaveBeenLastCalledWith(1);
  expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
});

test('a cover that goes on is the one in the middle, and the old one joins the stack', async () => {
  const view = await render(<Covers items={[X, Y, WORN]} />);
  await tapStack();
  await turn('decrement');
  const next = [Y, cover('a'), cover('x', true)];
  await act(() => view.rerender(<Covers items={next} />));
  expect(onIndex).toHaveBeenLastCalledWith(2);
  expect(screen.getByText('2 covers')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  expect(screen.getByLabelText('Dune, cover')).toBeTruthy();
});

test('covers arriving leave the worn one in the middle', async () => {
  const view = await render(<Covers items={[WORN]} />);
  await act(() => view.rerender(<Covers items={[X, Y, WORN]} />));
  expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  expect(styleOf('a').zIndex).toBeGreaterThan(styleOf('y').zIndex as number);
});

describe('with a 3D copy', () => {
  const COPY = { ...cover('copy'), copy: true } as CarouselItem;
  const xOf = (key: string) =>
    (styleOf(key).transform as { translateX?: number }[]).find(
      t => t.translateX !== undefined,
    )!.translateX!;

  test('it stands by itself at the left edge, in 3D, with the others under it', async () => {
    await render(<Covers items={[X, Y, COPY, WORN]} />);
    expect(
      screen.getAllByTestId('book-3d', { includeHiddenElements: true }),
    ).toHaveLength(1);
    expect(screen.getByText('Your copy')).toBeTruthy();
    // It isn't counted with them.
    expect(screen.getByText('2 more covers')).toBeTruthy();
    expect(xOf('copy')).toBeLessThan(xOf('a'));
    const { copy, stack } = {
      copy: copySpot(390, false),
      stack: stackSpot(390, true),
    };
    expect(stack.y - copy.y).toBeGreaterThan(CARD.height * copy.scale);
  });

  test('a tap on it brings it to the middle, a tap on the others the first of them', async () => {
    await render(<Covers items={[X, Y, COPY, WORN]} />);
    await act(() => fireEvent.press(screen.getByTestId('cover-copy')));
    expect(onIndex).toHaveBeenLastCalledWith(2);
    await turn('increment');
    await tapStack();
    expect(onIndex).toHaveBeenLastCalledWith(1);
  });

  test('worn, it is in the middle with only the others on its left', async () => {
    await render(
      <Covers items={[X, Y, { ...COPY, current: true } as CarouselItem]} />,
    );
    expect(screen.queryByText('Your copy')).toBeNull();
    expect(screen.getByText('2 covers')).toBeTruthy();
    expect(screen.getByTestId('book-3d')).toBeTruthy();
  });

  test('alone beside the worn cover, no others are counted', async () => {
    await render(<Covers items={[COPY, WORN]} />);
    expect(screen.getByText('Your copy')).toBeTruthy();
    expect(screen.queryByTestId('cover-stack')).toBeNull();
  });
});

test.each([320, 360, 390, 430])(
  'on a %i pt screen every small cover is whole, and clear of the book',
  width => {
    const book = -CARD.width / 2;
    const stacks = [0, 1, 2].map(over => stackSpot(width, false, over));
    for (const { x, scale } of [copySpot(width, false), ...stacks]) {
      const half = (CARD.width * scale) / 2;
      expect(x - half).toBeGreaterThanOrEqual(-width / 2);
      expect(x + half).toBeLessThan(book);
    }
  },
);

describe('the plus', () => {
  test('says its price, and a tap goes to open a cover', async () => {
    await render(<Covers items={[WORN]} />);
    expect(screen.getByText('20 Bloom')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByTestId('cover-plus')));
    expect(onPlus).toHaveBeenCalledTimes(1);
  });

  test('with too little Bloom a tap opens nothing, and it says how to earn', async () => {
    await render(<Covers items={[WORN]} balance={5} />);
    await act(() => fireEvent.press(screen.getByTestId('cover-plus')));
    expect(onPlus).not.toHaveBeenCalled();
    expect(screen.getByText('Not enough Bloom yet')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByText('How to earn')));
    expect(onHowToEarn).toHaveBeenCalled();
  });

  test('goes once every cover is opened', async () => {
    await render(<Covers items={[X, WORN]} canOpen={false} />);
    expect(screen.queryByTestId('cover-plus')).toBeNull();
  });
});

describe('covers of their own shapes', () => {
  const shaped = (
    key: string,
    width: number,
    height: number,
    current = false,
  ) =>
    ({
      ...cover(key, current),
      image: pictureOf(width, height),
    } as CarouselItem);
  const tallOf = () =>
    StyleSheet.flatten(screen.getByTestId('covers').props.style).height;

  test('the page is as tall as the cover in the middle, so the gap above it stays the same', async () => {
    const view = await render(
      <Covers
        items={[shaped('tall', 60, 100), shaped('low', 150, 100, true)]}
      />,
    );
    // 224 wide at most, and two thirds as tall.
    expect(styleOf('low')).toMatchObject({ width: 224, top: 0 });
    expect(tallOf()).toBe(149 + 16);
    await act(() =>
      view.rerender(<Covers items={[shaped('tall', 60, 100, true)]} />),
    );
    expect(tallOf()).toBe(264 + 16);
  });

  test('beside a low cover, the copy and the stack start at its top', () => {
    const low = { width: 224, height: 150 };
    const at = copySpot(390, false, CARD, low);
    const half = (CARD.height * at.scale) / 2;
    expect(low.height / 2 + at.y - half).toBeGreaterThanOrEqual(-0.5);
    expect(stackSpot(390, true, 0, CARD, low).y).toBeGreaterThan(
      at.y + half * 2,
    );
  });

  test('a small cover is whole in its place, whatever its shape', () => {
    const place = CARD.width * copySpot(390, true).scale;
    const broad = { width: 224, height: 150 };
    const { scale } = stackSpot(390, false, 0, broad);
    expect(broad.width * scale).toBeLessThanOrEqual(place + 0.01);
  });
});
