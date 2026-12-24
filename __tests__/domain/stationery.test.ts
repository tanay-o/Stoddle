// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  FINISHES,
  NOTE_SHAPES,
  PER_FINISH,
  STATIONERY_COLOURS,
  STATIONERY_NAMES,
  STATIONERY_PACKAGES,
  inFinish,
  stationeryColour,
} from '../../src/domain/stationery';
import type { Finish } from '../../src/domain/stationery';

test('there are six colours in each finish, each with its own id and name', () => {
  for (const finish of FINISHES)
    expect(STATIONERY_COLOURS.filter(c => c.finish === finish)).toHaveLength(
      PER_FINISH,
    );
  expect(new Set(STATIONERY_COLOURS.map(c => c.id)).size).toBe(18);
  expect(new Set(STATIONERY_COLOURS.map(c => c.name)).size).toBe(18);
  expect(stationeryColour('neon-Pink')).toMatchObject({
    name: 'Neon pink',
    hex: '#FF3FA4',
  });
});

test('an unknown colour is shown as the first one', () => {
  expect(stationeryColour('neon-Beige')).toBe(STATIONERY_COLOURS[0]);
});

test('another finish keeps the colour', () => {
  const to = (id: string, finish: Finish) => {
    const i = STATIONERY_COLOURS.findIndex(c => c.id === id);
    return STATIONERY_COLOURS[inFinish(i, finish)].id;
  };
  expect(to('normal-Pink', 'neon')).toBe('neon-Pink');
  expect(to('neon-Pink', 'glitter')).toBe('glitter-Rose');
  expect(to('glitter-Rose', 'normal')).toBe('normal-Pink');
  expect(to('normal-Blue', 'neon')).toBe('neon-Blue');
  expect(to('neon-Blue', 'glitter')).toBe('glitter-Blue');
  expect(to('normal-Green', 'glitter')).toBe('glitter-Emerald');
  expect(to('normal-Lilac', 'neon')).toBe('neon-Purple');
  expect(STATIONERY_COLOURS[inFinish(9, 'glitter')].finish).toBe('glitter');
});

test('every kind comes in exactly one package', () => {
  const kinds = STATIONERY_PACKAGES.flatMap(p => p.kinds);
  expect([...kinds].sort()).toEqual(Object.keys(STATIONERY_NAMES).sort());
});

test('every note shape is a closed outline', () => {
  for (const { path } of Object.values(NOTE_SHAPES)) {
    expect(path).toMatch(/^M.*Z$/);
    expect(path).not.toMatch(/NaN/);
  }
});
