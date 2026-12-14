// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { MistTone } from '../../src/domain/syncHealth';
import { DialMist } from '../../src/ui/DialMist';
import { mistHeight } from '../../src/ui/dialInset';
import { MIST_STILL_MS, useMistScroll } from '../../src/ui/mistScroll';

function Page({ tone }: { tone?: MistTone }) {
  return (
    <>
      <ScrollView testID="page" {...useMistScroll()} />
      <DialMist tone={tone} />
    </>
  );
}

const hidden = { includeHiddenElements: true };
const mist = () => screen.getByTestId('dial-mist', hidden);
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

/** How strong each layer is, the first to gather first. */
const strengths = () =>
  mist().children.map(
    layer =>
      StyleSheet.flatten((layer as ReturnType<typeof mist>).props.style)
        .opacity,
  );

test('it takes no touches and is as tall as its dome', async () => {
  await render(<Page />);
  expect(StyleSheet.flatten(mist().props.style).height).toBe(mistHeight(0));
  expect(mist().props.pointerEvents).toBe('none');
});

test('it clears by as much as the page scrolls, and gathers again when it stops', async () => {
  const { rerender } = await render(<Page />);
  // Jest's Reanimated lands every animation at once and reads styles only on a render.
  const after = async (ms: number) => {
    await pass(ms);
    // What that set off is queued for the UI thread.
    await pass(20);
    await rerender(<Page />);
    return strengths();
  };
  const scroll = (y: number) =>
    fireEvent.scroll(screen.getByTestId('page'), {
      nativeEvent: { contentOffset: { x: 0, y } },
    });
  expect(await after(0)).toEqual([1, 1, 1, 1, 1]);
  await scroll(0);
  await scroll(60);
  // Half clear: the first layer is still nearly whole, the last nearly gone.
  const [first, , , last] = await after(0);
  expect(first).toBeGreaterThan(0.8);
  expect(last).toBeLessThan(0.1);
  await scroll(120);
  expect(await after(0)).toEqual([0, 0, 0, 0, 0]);
  expect(await after(MIST_STILL_MS)).toEqual([1, 1, 1, 1, 1]);
});

/** How much each colour of the billows shows: leaf, red, amber, green. */
const billows = () => {
  const light = mist().children[4] as ReturnType<typeof mist>;
  return light.children.map(
    child =>
      StyleSheet.flatten((child as ReturnType<typeof mist>).props.style)
        .opacity,
  );
};

test('its billows take the colour of nearby sync', async () => {
  const { rerender } = await render(<Page />);
  const shown = async (tone?: MistTone) => {
    await rerender(<Page tone={tone} />);
    await pass(20);
    await rerender(<Page tone={tone} />);
    return billows();
  };
  expect(await shown()).toEqual([1, 0, 0, 0]);
  expect(await shown('alarm')).toEqual([0, 1, 0, 0]);
  expect(await shown('struggle')).toEqual([0, 0, 1, 0]);
  expect(await shown('recovered')).toEqual([0, 0, 0, 1]);
  expect(await shown('normal')).toEqual([1, 0, 0, 0]);
});

test('red never clears with scrolling', async () => {
  const { rerender } = await render(<Page tone="alarm" />);
  await pass(20);
  await fireEvent.scroll(screen.getByTestId('page'), {
    nativeEvent: { contentOffset: { x: 0, y: 0 } },
  });
  await fireEvent.scroll(screen.getByTestId('page'), {
    nativeEvent: { contentOffset: { x: 0, y: 200 } },
  });
  await pass(20);
  await rerender(<Page tone="alarm" />);
  expect(strengths()).toEqual([1, 1, 1, 1, 1]);
});
