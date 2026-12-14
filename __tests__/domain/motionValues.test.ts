// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DURATION,
  SPRING,
  exitMs,
  springPeak,
} from '../../src/domain/motionValues';
import { FLIGHT_MS } from '../../src/domain/coverFlight';

test('the durations are the kit table', () => {
  expect(DURATION).toEqual({
    quick: 150,
    standard: 250,
    emphasized: 450,
  });
});

test('exits are about 20% shorter than entrances', () => {
  expect(exitMs(250)).toBe(200);
  expect(exitMs(450)).toBe(360);
});

test('pop overshoots to about 1.08 and glide does not overshoot', () => {
  const pop = springPeak(SPRING.pop);
  expect(pop).toBeGreaterThanOrEqual(1.05);
  expect(pop).toBeLessThanOrEqual(1.1);
  expect(springPeak(SPRING.glide)).toBeLessThanOrEqual(1.0005);
});

test('the domain timings read from the kit', () => {
  expect(FLIGHT_MS).toBe(DURATION.emphasized);
});
