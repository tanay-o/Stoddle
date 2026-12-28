// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, renderHook } from '@testing-library/react-native';

import { MIST_RECOVERED_MS } from '../../src/domain/motionValues';
import { useMistTone } from '../../src/features/useMistTone';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

const initialIdentity = useIdentity.getState();

const sync = (
  now: 'off' | 'on' | 'failed' | 'starting',
  bluetoothOn: boolean,
) =>
  act(async () => {
    useIdentity.setState({ sync: now });
    useSyncHealth.setState({ access: 'allowed', bluetoothOn });
  });

beforeEach(async () => {
  jest.useFakeTimers();
  await sync('on', true);
});
afterEach(() => {
  jest.useRealTimers();
  useIdentity.setState(initialIdentity, true);
  useSyncHealth.getState().reset();
});

test('red while Bluetooth is off, then green for a moment once it is back', async () => {
  const { result } = await renderHook(() => useMistTone(true));
  expect(result.current).toBe('normal');
  await sync('on', false);
  expect(result.current).toBe('alarm');
  await sync('on', true);
  expect(result.current).toBe('recovered');
  await act(async () => jest.advanceTimersByTime(MIST_RECOVERED_MS));
  expect(result.current).toBe('normal');
});

test('amber while sync has failed, kept through a retry, green once it runs', async () => {
  const { result } = await renderHook(() => useMistTone(true));
  await sync('starting', true);
  expect(result.current).toBe('normal');
  await sync('failed', true);
  expect(result.current).toBe('struggle');
  await sync('starting', true);
  expect(result.current).toBe('struggle');
  await sync('failed', true);
  expect(result.current).toBe('struggle');
  await sync('starting', true);
  await sync('on', true);
  expect(result.current).toBe('recovered');
});

test('a normal launch shows no colour', async () => {
  await sync('starting', true);
  const { result } = await renderHook(() => useMistTone(true));
  expect(result.current).toBe('normal');
  await sync('on', true);
  expect(result.current).toBe('normal');
});

test('red outranks amber', async () => {
  const { result } = await renderHook(() => useMistTone(true));
  await sync('failed', false);
  expect(result.current).toBe('alarm');
});

test('the usual mist away from nearby screens', async () => {
  const { result } = await renderHook(() => useMistTone(false));
  await sync('on', false);
  expect(result.current).toBe('normal');
});

test('red while sync is off, kept while it starts, green once it is on', async () => {
  await sync('off', true);
  const { result } = await renderHook(() => useMistTone(true));
  expect(result.current).toBe('alarm');
  await sync('starting', true);
  expect(result.current).toBe('alarm');
  await sync('on', true);
  expect(result.current).toBe('recovered');
});
