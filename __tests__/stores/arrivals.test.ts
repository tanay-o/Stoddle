// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState } from 'react-native';

import {
  ARRIVAL_QUIET_MS,
  noteArrival,
  resetArrivals,
  useArrivals,
} from '../../src/stores/arrivals';

const onScreen = (state: 'active' | 'background') => {
  (AppState as { currentState: string }).currentState = state;
};
const felt = () => useArrivals.getState().count;

beforeEach(() => {
  resetArrivals();
  onScreen('active');
});

test('a backlog arriving together is felt once, and what comes later again', () => {
  noteArrival(0);
  noteArrival(ARRIVAL_QUIET_MS - 1);
  noteArrival(2 * ARRIVAL_QUIET_MS - 2);
  expect(felt()).toBe(1);
  noteArrival(3 * ARRIVAL_QUIET_MS);
  expect(felt()).toBe(2);
});

test('nothing is felt while Stoddle is not in front', () => {
  onScreen('background');
  noteArrival(0);
  expect(felt()).toBe(0);
});
