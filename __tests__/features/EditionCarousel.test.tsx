// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import * as unlocks from '../../src/domain/unlocks';
import type { CarouselItem } from '../../src/domain/unlocks';
import { EditionCarousel } from '../../src/features/log/EditionCarousel';

const cover = (key: string): CarouselItem => ({
  kind: 'cover',
  key,
  image: `data:image/jpeg;base64,/9j/${key}`,
  tier: null,
  coverId: null,
  current: key === 'a',
});
const pull = (lockedCount: number): CarouselItem => ({
  kind: 'pull',
  key: 'pull',
  lockedCount,
});

const A = cover('a');
const MORE = [cover('x'), cover('y'), A, pull(4)];

function Carousel({
  items,
  startKey,
  onIndex,
  balance = 0,
  onPull = () => {},
}: {
  items: CarouselItem[];
  startKey: string;
  onIndex: (index: number) => void;
  balance?: number;
  onPull?: () => void;
}) {
  return (
    <GestureHandlerRootView>
      <EditionCarousel
        title="Dune"
        binding="oxblood"
        items={items}
        startKey={startKey}
        balance={balance}
        onHowToEarn={() => {}}
        onOpen={() => {}}
        onIndex={onIndex}
        onPull={onPull}
      />
    </GestureHandlerRootView>
  );
}

const zIndexOf = (key: string) =>
  StyleSheet.flatten(screen.getByTestId(`edition-${key}`).props.style)
    .zIndex as number;

afterEach(() => jest.restoreAllMocks());

describe('the opened cover stays in the middle while editions load', () => {
  test('editions arriving round it leave it in the middle, from the first frame', async () => {
    const onIndex = jest.fn();
    const view = await render(
      <Carousel items={[A]} startKey="a" onIndex={onIndex} />,
    );
    expect(screen.getByText('Edition 1 of 1')).toBeTruthy();

    const caption = jest.spyOn(unlocks, 'carouselCaption');
    await act(() =>
      view.rerender(<Carousel items={MORE} startKey="a" onIndex={onIndex} />),
    );
    // Every render with the new cards already has `a` in the middle: no frame with `x` there.
    expect(caption.mock.calls.length).toBeGreaterThan(0);
    for (const [index, count] of caption.mock.calls) {
      expect([index, count]).toEqual([2, 4]);
    }
    expect(onIndex).toHaveBeenCalledTimes(1);
    expect(onIndex).toHaveBeenCalledWith(2);
    expect(screen.getByText('Edition 3 of 4')).toBeTruthy();
    expect(screen.getByLabelText('Dune, cover')).toBeTruthy();
  });

  test('the other editions draw behind the middle cover, further ones further back', async () => {
    const onIndex = jest.fn();
    const view = await render(
      <Carousel items={[A]} startKey="a" onIndex={onIndex} />,
    );
    await act(() =>
      view.rerender(<Carousel items={MORE} startKey="a" onIndex={onIndex} />),
    );
    const middle = zIndexOf('a');
    expect(middle).toBeGreaterThan(zIndexOf('y'));
    expect(middle).toBeGreaterThan(zIndexOf('pull'));
    expect(zIndexOf('y')).toBeGreaterThan(zIndexOf('x'));
    const elevation = (key: string) =>
      StyleSheet.flatten(screen.getByTestId(`edition-${key}`).props.style)
        .elevation as number;
    expect(elevation('a')).toBeGreaterThan(elevation('y'));
    expect(elevation('y')).toBeGreaterThan(elevation('x'));
  });

  test('the same start again does nothing', async () => {
    const onIndex = jest.fn();
    const view = await render(
      <Carousel items={MORE} startKey="a" onIndex={onIndex} />,
    );
    await act(() =>
      view.rerender(<Carousel items={MORE} startKey="a" onIndex={onIndex} />),
    );
    expect(onIndex).not.toHaveBeenCalled();
    expect(screen.getByText('Edition 3 of 4')).toBeTruthy();
  });

  test('a new start on the card already in the middle does nothing', async () => {
    const onIndex = jest.fn();
    const view = await render(
      <Carousel items={MORE} startKey="a" onIndex={onIndex} />,
    );
    await act(() =>
      fireEvent(
        screen.getByLabelText('Editions of Dune'),
        'accessibilityAction',
        { nativeEvent: { actionName: 'increment' } },
      ),
    );
    expect(onIndex).toHaveBeenLastCalledWith(3);
    onIndex.mockClear();
    await act(() =>
      view.rerender(
        <Carousel items={MORE} startKey="pull" onIndex={onIndex} />,
      ),
    );
    expect(onIndex).not.toHaveBeenCalled();
    expect(screen.getByText('Edition 4 of 4')).toBeTruthy();
  });

  test('a new start elsewhere still turns there', async () => {
    const onIndex = jest.fn();
    const view = await render(
      <Carousel items={MORE} startKey="a" onIndex={onIndex} />,
    );
    await act(() =>
      view.rerender(
        <Carousel items={MORE} startKey="pull" onIndex={onIndex} />,
      ),
    );
    expect(onIndex).toHaveBeenCalledWith(3);
    expect(screen.getByText('Edition 4 of 4')).toBeTruthy();
  });
});

describe('the pull card', () => {
  test('in the middle with Bloom enough, a tap opens the cover pull', async () => {
    const onPull = jest.fn();
    await render(
      <Carousel
        items={[A, pull(7)]}
        startKey="pull"
        onIndex={() => {}}
        balance={40}
        onPull={onPull}
      />,
    );
    expect(screen.getByText('7 covers to find')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByLabelText(/Open a cover/)));
    expect(onPull).toHaveBeenCalledTimes(1);
  });

  test('with too little Bloom, a tap opens nothing and says how to earn', async () => {
    const onPull = jest.fn();
    await render(
      <Carousel
        items={[A, pull(1)]}
        startKey="pull"
        onIndex={() => {}}
        balance={5}
        onPull={onPull}
      />,
    );
    await act(() => fireEvent.press(screen.getByLabelText(/Open a cover/)));
    expect(onPull).not.toHaveBeenCalled();
    expect(screen.getByText('Not enough Bloom yet · How to earn')).toBeTruthy();
  });
});
