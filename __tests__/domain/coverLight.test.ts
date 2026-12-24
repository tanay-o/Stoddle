// SPDX-License-Identifier: AGPL-3.0-or-later
import { coverLight } from '../../src/domain/coverLight';

const channels = (hex: string) =>
  [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));

test('a dark cover’s light keeps its hue and is light enough to show', () => {
  const [r, g, b] = channels(coverLight(['#3a1018'])!);
  expect(r).toBeGreaterThan(b);
  expect(b).toBeGreaterThan(g);
  expect(r).toBeGreaterThan(140);
});

test('black, white and grey give way to a colour the cover also has', () => {
  expect(coverLight(['#101010', '#e07020'])).toBe(coverLight(['#e07020']));
  expect(coverLight(['#ffffff', '#101010'])).toBe('#9e9e9e');
});

test('no colours, no light', () => {
  expect(coverLight([])).toBeNull();
});
