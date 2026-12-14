// SPDX-License-Identifier: AGPL-3.0-or-later
import { duration, motionTiming, spring } from '../../src/ui/motion';

test('a timing uses the kit duration, or a quick fade under Reduce Motion', () => {
  expect(motionTiming('standard', 'out', false).duration).toBe(250);
  expect(motionTiming('emphasized', 'out', true).duration).toBe(duration.quick);
});

test('exits are shorter and springs carry the kit values', () => {
  expect(motionTiming('standard', 'in', false).duration).toBe(200);
  expect(spring.glide.stiffness).toBe(220);
  expect(spring.pop.damping).toBe(21.7);
});
