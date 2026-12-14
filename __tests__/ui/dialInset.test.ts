// SPDX-License-Identifier: AGPL-3.0-or-later
import { dialInset, dialSpace, mistHeight } from '../../src/ui/dialInset';
import { sizes } from '../../src/ui/theme';

test("the dial's clearance is the dial with its gaps above and below", () => {
  // 64 dial, 4 below it, 8 above it.
  expect(sizes.dialClearance).toBe(76);
});

test('the space the dial takes sits above the home indicator', () => {
  // 34 inset + 4 gap below, 64 dial, 8 above.
  expect(dialSpace(34)).toBe(110);
  // No inset: 8 + 4 below.
  expect(dialSpace(0)).toBe(84);
});

test("a screen's content ends above the dial, where its mist is too faint to see", () => {
  expect(mistHeight(34)).toBe(162);
  expect(dialInset(34)).toBe(150);
  expect(dialInset(0)).toBe(124);
});
