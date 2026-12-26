// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  missingSides,
  sidesLine,
  cleanCameFrom,
  fillCopy,
  showsCopyButton,
  wearsCopy,
} from '../../src/domain/bookCopy';
import type { BookCopy } from '../../src/domain/bookCopy';

const copy = (over: Partial<BookCopy> = {}): BookCopy => ({
  bookId: 'a',
  front: 'data:mine',
  frontSource: 'guess',
  spine: null,
  back: null,
  cameFrom: null,
  condition: null,
  updatedAt: 1,
  ...over,
});

describe('wearing your copy', () => {
  test("an owned book with its copy's cover on wears its copy", () => {
    expect(wearsCopy(true, copy(), 'data:mine')).toBe(true);
  });

  test('another cover on is not the copy, and brings the button', () => {
    expect(wearsCopy(true, copy(), 'data:other')).toBe(false);
    expect(showsCopyButton(true, copy(), 'data:other')).toBe(true);
  });

  test('no button while the copy’s own cover shows', () => {
    expect(showsCopyButton(true, copy(), 'data:mine')).toBe(false);
  });

  test('a book on its binding still shows the button', () => {
    expect(showsCopyButton(true, copy(), undefined)).toBe(true);
  });

  test('Not Owned hides the copy', () => {
    expect(wearsCopy(false, copy(), 'data:mine')).toBe(false);
    expect(showsCopyButton(false, copy(), 'data:other')).toBe(false);
  });

  test('a copy with no cover yet has no button', () => {
    expect(showsCopyButton(true, copy({ front: null }), 'data:x')).toBe(false);
    expect(showsCopyButton(true, null, 'data:x')).toBe(false);
    expect(wearsCopy(true, copy({ front: null }), undefined)).toBe(false);
  });
});

describe('two copies made one', () => {
  test('what the kept one lacks comes from the other', () => {
    const kept = copy({ condition: 'good' });
    const other = copy({
      bookId: 'b',
      spine: 'data:spine',
      back: 'data:back',
      cameFrom: 'A gift',
      condition: 'read',
    });
    expect(fillCopy(kept, other)).toEqual({
      ...kept,
      spine: 'data:spine',
      back: 'data:back',
      cameFrom: 'A gift',
    });
  });

  test('a photographed front wins over a guess, never the other way', () => {
    const guess = copy();
    const photo = copy({ front: 'data:photo', frontSource: 'photo' });
    expect(fillCopy(guess, photo).front).toBe('data:photo');
    expect(fillCopy(guess, photo).frontSource).toBe('photo');
    expect(fillCopy(photo, guess).front).toBe('data:photo');
  });

  test('two different notes are both kept', () => {
    expect(
      fillCopy(copy({ cameFrom: 'A gift' }), copy({ cameFrom: 'The market' }))
        .cameFrom,
    ).toBe('A gift\nThe market');
    expect(
      fillCopy(copy({ cameFrom: 'A gift' }), copy({ cameFrom: 'A gift' }))
        .cameFrom,
    ).toBe('A gift');
  });

  test('a note already joined is not added again', () => {
    const joined = copy({ cameFrom: 'A gift\nThe market' });
    const one = copy({ cameFrom: 'The market' });
    expect(fillCopy(joined, one).cameFrom).toBe('A gift\nThe market');
    expect(fillCopy(one, joined).cameFrom).toBe('A gift\nThe market');
  });
});

test('a note is trimmed, and an empty one is none', () => {
  expect(cleanCameFrom('  A gift \n')).toBe('A gift');
  expect(cleanCameFrom('   ')).toBeNull();
});

describe('the photos still missing', () => {
  const sides = (over: Partial<BookCopy>) => missingSides(copy(over));

  test('a front Stoddle guessed counts as missing', () => {
    expect(missingSides(null)).toEqual(['front', 'spine', 'back']);
    expect(
      sides({ front: 'a', frontSource: 'guess', spine: 's', back: 'b' }),
    ).toEqual(['front']);
    expect(
      sides({ front: 'a', frontSource: 'photo', spine: null, back: 'b' }),
    ).toEqual(['spine']);
    expect(
      sides({ front: 'a', frontSource: 'photo', spine: 's', back: 'b' }),
    ).toEqual([]);
  });

  test('they are named in a line', () => {
    expect(sidesLine([])).toBe('');
    expect(sidesLine(['spine'])).toBe('Spine');
    expect(sidesLine(['spine', 'back'])).toBe('Spine and back');
    expect(sidesLine(['front', 'spine', 'back'])).toBe('Front, spine and back');
  });
});
