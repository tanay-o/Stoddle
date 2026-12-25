// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  goalLine,
  goalNumbers,
  goalStart,
  goalUnit,
} from '../../src/domain/goalQuestions';
import { GOAL_KINDS } from '../../src/domain/goals';

test('every question starts on a number it offers, and every number has a line', () => {
  for (const kind of GOAL_KINDS) {
    const numbers = goalNumbers(kind, null);
    expect(numbers).toContain(goalStart(kind));
    for (const n of numbers) expect(goalLine(kind, n)).not.toBe('');
  }
});

test('a line holds until the next one', () => {
  expect(goalLine('books', 23)).toBe('The kettle has been informed.');
  expect(goalLine('books', 24)).toMatch(/^Two a month/);
  expect(goalLine('minutes', 40)).toBe('The telephone has stopped asking.');
});

test('a goal of your own is always among the numbers, in its place', () => {
  expect(goalNumbers('books', 400).at(-1)).toBe(400);
  const minutes = goalNumbers('minutes', 12);
  expect(minutes.slice(0, 4)).toEqual([5, 10, 12, 15]);
  expect(goalNumbers('days', 3)).toHaveLength(7);
});

test('one is said as one', () => {
  expect(goalUnit('books', 1, 2027)).toBe('book in 2027');
  expect(goalUnit('days', 4, 2027)).toBe('days a week');
});
