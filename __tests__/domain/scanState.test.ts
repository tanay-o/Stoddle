// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BLUR_FOR_MS,
  OTHER_FOR_MS,
  STUCK_AFTER_MS,
  lookingHint,
  mistFor,
  see,
  startLooking,
} from '../../src/domain/scanState';
import type { Sight } from '../../src/domain/scanState';

const DUNE = '9780441172719';
const OTHER = '4006381333931';
const sharp = { codes: [], sharpness: 500, brightness: 0.5 };
const blurred = { codes: [], sharpness: 2, brightness: 0.5 };
const dark = { codes: [], sharpness: 2, brightness: 0.03 };

/** Shows the camera the same frame at each of these times. */
const watch = (
  frame: Parameters<typeof see>[1],
  times: number[],
  from: Sight = startLooking(0),
) => times.reduce((sight, now) => see(sight, frame, now), from);

describe('reading the ISBN', () => {
  const read = { codes: [OTHER, DUNE], sharpness: null, brightness: null };

  test('one read is not enough; two that match are', () => {
    const once = see(startLooking(0), read, 100);
    expect(once.isbn).toBeNull();
    expect(see(once, read, 200).isbn).toBe(DUNE);
  });

  test('two different reads start the count again', () => {
    const second = { ...read, codes: ['9780141439518'] };
    const mixed = see(see(startLooking(0), read, 100), second, 200);
    expect(mixed.isbn).toBeNull();
    expect(see(mixed, second, 300).isbn).toBe('9780141439518');
  });

  test('a frame without a code between them does not matter', () => {
    const sight = see(see(startLooking(0), read, 100), sharp, 200);
    expect(see(sight, read, 300).isbn).toBe(DUNE);
  });
});

describe('what stands in the way', () => {
  test('nothing at first', () => {
    expect(lookingHint(startLooking(0), 0)).toBe('looking');
    expect(lookingHint(watch(sharp, [100, 400]), 500)).toBe('looking');
  });

  test('a blurred moment passes; staying blurred says so', () => {
    expect(lookingHint(watch(blurred, [100]), 200)).toBe('looking');
    const lasting = watch(blurred, [100, 100 + BLUR_FOR_MS]);
    expect(lookingHint(lasting, 100 + BLUR_FOR_MS)).toBe('blurry');
    const cleared = see(lasting, sharp, 2000);
    expect(lookingHint(cleared, 2000)).toBe('looking');
  });

  test('dark comes before blurred: a dark frame is never sharp', () => {
    expect(
      lookingHint(watch(dark, [100, 100 + BLUR_FOR_MS]), 100 + BLUR_FOR_MS),
    ).toBe('dark');
  });

  test('after four seconds without a read it says it is stuck', () => {
    expect(lookingHint(startLooking(0), STUCK_AFTER_MS - 1)).toBe('looking');
    expect(lookingHint(startLooking(0), STUCK_AFTER_MS)).toBe('stuck');
  });

  test("a phone that can't tell blur never says blurry", () => {
    const blind = { codes: [], sharpness: null, brightness: null };
    expect(lookingHint(watch(blind, [0, 3000]), 3000)).toBe('looking');
    expect(lookingHint(watch(blind, [0, 4000]), 4000)).toBe('stuck');
  });

  test('another barcode is ignored at first, and named once it stays alone in view', () => {
    const tin = { codes: [OTHER], sharpness: 500, brightness: 0.5 };
    expect(lookingHint(watch(tin, [100, 300]), 300)).toBe('looking');
    const staying = watch(tin, [100, 600, 1100, 100 + OTHER_FOR_MS]);
    expect(lookingHint(staying, 100 + OTHER_FOR_MS)).toBe('notBook');
  });

  test('a barcode that has gone is not named, even by a phone that only reports codes', () => {
    const tin = { codes: [OTHER], sharpness: null, brightness: null };
    const gone = watch(tin, [100, 300]);
    expect(lookingHint(gone, 300 + OTHER_FOR_MS)).toBe('looking');
  });

  test('a price barcode next to the ISBN is never an error', () => {
    const tin = { codes: [OTHER], sharpness: 500, brightness: 0.5 };
    const both = { ...tin, codes: [OTHER, DUNE] };
    const sight = see(watch(tin, [100, 900]), both, 1000);
    expect(lookingHint(sight, 100 + OTHER_FOR_MS)).toBe('looking');
  });
});

test('each state has its mist', () => {
  expect(mistFor('looking')).toBe('normal');
  for (const hint of ['blurry', 'dark', 'stuck'] as const)
    expect(mistFor(hint)).toBe('struggle');
  expect(mistFor('read')).toBe('recovered');
  expect(mistFor('finding')).toBe('seeking');
  expect(mistFor('notBook')).toBe('alarm');
  expect(mistFor('failed')).toBe('alarm');
});
