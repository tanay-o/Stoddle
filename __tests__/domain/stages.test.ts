// SPDX-License-Identifier: AGPL-3.0-or-later
import { stageAt } from '../../src/domain/stages';

test('a place on the bar is its nearest stop, and never past an end', () => {
  expect([-40, 0, 49, 51, 160, 400, 999].map(x => stageAt(x, 400, 5))).toEqual([
    0, 0, 0, 1, 2, 4, 4,
  ]);
});

test('a bar not measured yet, or with one stop, is at its start', () => {
  expect(stageAt(50, 0, 5)).toBe(0);
  expect(stageAt(50, 400, 1)).toBe(0);
});
