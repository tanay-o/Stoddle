// SPDX-License-Identifier: AGPL-3.0-or-later
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import {
  QUIET_MS,
  attachCatchingUp,
  useCatchingUp,
} from '../../src/stores/catchingUp';
import { configureServices } from '../../src/stores/services';

test('several changes at once are a circle catching up; one alone is not', () => {
  jest.useFakeTimers();
  const mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve({}) } as never);
  attachCatchingUp();
  const change = () =>
    mesh.emit({ type: 'doc_changed', circle: 'c1', doc: 'log' });
  change();
  change();
  expect(useCatchingUp.getState().circleId).toBeNull();
  jest.advanceTimersByTime(6000);
  change();
  expect(useCatchingUp.getState().circleId).toBeNull();
  change();
  change();
  expect(useCatchingUp.getState().circleId).toBe('c1');
  jest.advanceTimersByTime(QUIET_MS - 1);
  change();
  jest.advanceTimersByTime(QUIET_MS - 1);
  expect(useCatchingUp.getState().circleId).toBe('c1');
  jest.advanceTimersByTime(2);
  expect(useCatchingUp.getState().circleId).toBeNull();
  jest.useRealTimers();
});
