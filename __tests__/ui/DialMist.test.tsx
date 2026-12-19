// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Dimensions, ScrollView, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { MistTone } from '../../src/domain/syncHealth';
import { DialMist, shaderColour } from '../../src/ui/DialMist';
import { mistHeight } from '../../src/ui/dialInset';
import { MIST_STILL_MS, useMistScroll } from '../../src/ui/mistScroll';
import { MIST_SHADER } from '../../src/ui/mistShader';
import { palettes } from '../../src/ui/theme';

function Page({
  tone,
  top,
  capsule,
}: {
  tone?: MistTone;
  top?: number;
  capsule?: string;
}) {
  return (
    <>
      <ScrollView testID="page" {...useMistScroll()} />
      <DialMist
        tone={tone}
        top={top}
        capsule={capsule && <Text>{capsule}</Text>}
      />
    </>
  );
}

const hidden = { includeHiddenElements: true };
const mist = () => screen.getByTestId('dial-mist', hidden);
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

interface Uniforms {
  size: number[];
  amount: number;
  paper: number[];
  usual: number[];
  alarm: number[];
  tone: number[];
  seeking: number[];
  seek: number;
  drop: number;
}
/** What the shader is given this render. */
const uniforms = () =>
  (
    screen.getByTestId('skia-shader', hidden).props.uniforms as {
      value: Uniforms;
    }
  ).value;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('it is as tall as its dome, and only its capsule takes touches', async () => {
  await render(<Page />);
  expect(StyleSheet.flatten(mist().props.style).height).toBe(mistHeight(0));
  expect(mist().props.pointerEvents).toBe('box-none');
  expect(mist().children[0]).toHaveProp('pointerEvents', 'none');
  expect(uniforms().size[1]).toBe(mistHeight(0));
});

test('the shader is drawn from the theme', async () => {
  await render(<Page />);
  expect(screen.getByTestId('skia-shader', hidden).props.source).toEqual({
    source: MIST_SHADER,
  });
  expect(uniforms().paper).toEqual(shaderColour(palettes.light.paper));
  expect(uniforms().usual).toEqual(shaderColour(palettes.light.leaf));
  expect(uniforms().alarm).toEqual(shaderColour(palettes.light.danger));
  expect(shaderColour('#FF8000')).toEqual([1, 128 / 255, 0]);
});

test('it clears by as much as the page scrolls, and gathers again when it stops', async () => {
  const { rerender } = await render(<Page />);
  // Jest's Reanimated lands every animation at once and reads values only on a render.
  const after = async (ms: number) => {
    await pass(ms);
    // What that set off is queued for the UI thread.
    await pass(20);
    await rerender(<Page />);
    return uniforms().amount;
  };
  const scroll = (y: number) =>
    fireEvent.scroll(screen.getByTestId('page'), {
      nativeEvent: { contentOffset: { x: 0, y } },
    });
  expect(await after(0)).toBe(1);
  await scroll(0);
  await scroll(60);
  expect(await after(0)).toBeCloseTo(0.5);
  await scroll(120);
  expect(await after(0)).toBe(0);
  expect(await after(MIST_STILL_MS)).toBe(1);
});

test('its ribbons take the colour of nearby sync', async () => {
  const { rerender } = await render(<Page />);
  const shown = async (tone?: MistTone) => {
    await rerender(<Page tone={tone} />);
    await pass(20);
    await rerender(<Page tone={tone} />);
    return uniforms().tone;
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
  expect(uniforms().amount).toBe(1);
});

test('the capsule sits above the dial and fades with the mist', async () => {
  const { rerender } = await render(<Page tone="struggle" capsule="Why" />);
  await pass(20);
  await rerender(<Page tone="struggle" capsule="Why" />);
  const capsule = () => screen.getByTestId('dial-mist-capsule');
  expect(screen.getByText('Why')).toBeTruthy();
  expect(StyleSheet.flatten(capsule().props.style).opacity).toBe(1);
  await fireEvent.scroll(screen.getByTestId('page'), {
    nativeEvent: { contentOffset: { x: 0, y: 0 } },
  });
  await fireEvent.scroll(screen.getByTestId('page'), {
    nativeEvent: { contentOffset: { x: 0, y: 120 } },
  });
  await pass(20);
  await rerender(<Page tone="struggle" capsule="Why" />);
  expect(StyleSheet.flatten(capsule().props.style).opacity).toBe(0);
});

test('the book scanner raises it to its box, never below the usual height', async () => {
  const { height } = Dimensions.get('window');
  const { rerender } = await render(<Page top={height - 400} />);
  expect(StyleSheet.flatten(mist().props.style).height).toBe(400);
  expect(uniforms().size[1]).toBe(400);
  expect(uniforms().drop).toBe(0);
  await rerender(<Page top={height - 10} />);
  await pass(20);
  await rerender(<Page top={height - 10} />);
  expect(uniforms().size[1]).toBe(mistHeight(0));
});

test('finding a book shows the accent', async () => {
  const { rerender } = await render(<Page tone="seeking" />);
  await rerender(<Page tone="seeking" />);
  expect(uniforms().seek).toBe(1);
  expect(uniforms().tone).toEqual([0, 0, 0, 0]);
  expect(uniforms().seeking).toEqual(shaderColour(palettes.light.buckram));
});
