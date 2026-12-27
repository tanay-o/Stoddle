// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';

import { OUTER, optionOffset } from '../../src/domain/dial';
import { DialFluid } from '../../src/features/DialFluid';

const hidden = { includeHiddenElements: true };

async function drawn(
  home: number,
  progress: number,
  thumb = -1,
  ringTab = -1,
): Promise<any[][]> {
  const [out, at, tabs, up] = [progress, home, ringTab, thumb].map(value =>
    makeMutable(value),
  );
  const held = makeMutable(1);
  await render(
    <DialFluid
      home={at}
      ringTab={tabs}
      angles={[165, 90, 15]}
      turns={[0, 1, 2]}
      radius={116}
      stagger={0.06}
      litScale={1.15}
      progress={out}
      held={held}
      litIndex={up}
      left={195}
      bottom={66}
      reduceMotion={false}
    />,
  );
  return screen.getByTestId('skia-path', hidden).props.path.value;
}
const middleOf = (circle: any[]) => circle.slice(1, 3) as number[];

test('closed, or on a page with no tab on the dial, nothing is drawn', async () => {
  expect(await drawn(0, 0)).toEqual([]);
  expect(await drawn(-1, 1)).toEqual([]);
});

test('open, the button and the open tab’s gem are one shape', async () => {
  const shape = await drawn(1, 1);
  const [button, gem] = shape.filter(step => step[0] === 'circle');
  expect(middleOf(gem)[0]).toBeCloseTo(middleOf(button)[0]);
  expect(middleOf(button)[1] - middleOf(gem)[1]).toBeCloseTo(116);
  expect(shape.filter(step => step[0] === 'cubic')).toHaveLength(4);
  expect(shape.at(-1)).toEqual(['close']);
});

test('just leaving, the gem is still inside the button', async () => {
  const shape = await drawn(0, 0.02);
  expect(shape.map(step => step[0])).toEqual(['circle', 'circle']);
});

test('with the thumb on another gem, the button flows into that one', async () => {
  const [button, gem] = (await drawn(0, 1, 2)).filter(s => s[0] === 'circle');
  const { x, y } = optionOffset(15, 116);
  expect(middleOf(gem)[0] - middleOf(button)[0]).toBeCloseTo(x);
  expect(middleOf(gem)[1] - middleOf(button)[1]).toBeCloseTo(y);
});

test('with the thumb on a tab’s own gems, it stays with that tab', async () => {
  const [button, gem] = (await drawn(0, 1, OUTER + 1, 1)).filter(
    s => s[0] === 'circle',
  );
  expect(middleOf(gem)[0]).toBeCloseTo(middleOf(button)[0]);
});
