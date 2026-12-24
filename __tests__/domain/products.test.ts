// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  FINISHES,
  NOTE_SHAPES,
  PER_FINISH,
  PRODUCT_COLOURS,
  PRODUCT_NAMES,
  PRODUCT_PACKAGES,
  inFinish,
  productColour,
} from '../../src/domain/products';

test('there are six colours in each finish, each with its own id and name', () => {
  for (const finish of FINISHES)
    expect(PRODUCT_COLOURS.filter(c => c.finish === finish)).toHaveLength(
      PER_FINISH,
    );
  expect(new Set(PRODUCT_COLOURS.map(c => c.id)).size).toBe(18);
  expect(new Set(PRODUCT_COLOURS.map(c => c.name)).size).toBe(18);
  expect(productColour('neon-Pink')).toMatchObject({
    name: 'Neon pink',
    hex: '#FF3FA4',
  });
});

test('an unknown colour is shown as the first one', () => {
  expect(productColour('neon-Beige')).toBe(PRODUCT_COLOURS[0]);
});

test('changing the finish keeps the place among its six', () => {
  expect(inFinish(1, 'glitter')).toBe(13);
  expect(inFinish(13, 'normal')).toBe(1);
  expect(PRODUCT_COLOURS[inFinish(9, 'glitter')].finish).toBe('glitter');
});

test('every product comes in exactly one package', () => {
  const kinds = PRODUCT_PACKAGES.flatMap(p => p.kinds);
  expect([...kinds].sort()).toEqual(Object.keys(PRODUCT_NAMES).sort());
});

test('every note shape is a closed outline', () => {
  for (const { path } of Object.values(NOTE_SHAPES)) {
    expect(path).toMatch(/^M.*Z$/);
    expect(path).not.toMatch(/NaN/);
  }
});
