// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  PAGE_STEPS,
  backFrom,
  firstStep,
  nextStep,
} from '../../src/domain/pageSteps';

test('the steps follow each other, and the last leads nowhere else', () => {
  expect(firstStep(false)).toBe('write');
  expect(PAGE_STEPS.map(nextStep)).toEqual([
    'draw',
    'add',
    'whole',
    'place',
    'place',
  ]);
});

test('Back goes a step back, and leaves from the first', () => {
  expect(PAGE_STEPS.map(step => backFrom(step, false))).toEqual([
    null,
    'write',
    'draw',
    'add',
    'whole',
  ]);
});

test('a photo starts at drawing, and is left from there', () => {
  expect(firstStep(true)).toBe('draw');
  expect(backFrom('draw', true)).toBeNull();
  expect(backFrom('add', true)).toBe('draw');
});
