// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BACKGROUND_KEY,
  CIRCLE_BACKGROUNDS,
  backgroundById,
  backgroundFromValue,
  backgroundValue,
} from '../../src/domain/circleBackground';

test('eight bundled paintings, numbered 1 to 8 for good', () => {
  expect(CIRCLE_BACKGROUNDS.map(b => b.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  for (const b of CIRCLE_BACKGROUNDS) {
    expect(b.title).not.toBe('');
    expect(b.artist).not.toBe('');
  }
  expect(BACKGROUND_KEY).toBe('background');
});

test('only the number travels, as an int', () => {
  expect(backgroundValue(3)).toEqual({ kind: 'int', value: 3 });
  expect(backgroundFromValue({ kind: 'int', value: 3 })).toBe(3);
});

test('a number this phone does not know yet is kept, but shows no painting', () => {
  expect(backgroundFromValue({ kind: 'int', value: 23 })).toBe(23);
  expect(backgroundById(23)).toBeNull();
  expect(backgroundById(1)?.artist).toBe('Caspar David Friedrich');
});

test('anything else is no background', () => {
  expect(backgroundFromValue(null)).toBeNull();
  expect(
    backgroundFromValue({ kind: 'text', value: 'data:image/jpeg;base64,AAAA' }),
  ).toBeNull();
  expect(backgroundFromValue({ kind: 'int', value: 0 })).toBeNull();
  expect(backgroundFromValue({ kind: 'int', value: 2.5 })).toBeNull();
  // docJson gives the plain number.
  expect(backgroundFromValue(4)).toBe(4);
});
