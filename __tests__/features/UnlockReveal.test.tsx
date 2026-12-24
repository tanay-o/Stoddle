// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { trigger, triggerPattern } from 'react-native-haptic-feedback';

import { CHARGE_MS, UnlockReveal } from '../../src/features/log/UnlockReveal';

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(trigger).mockClear();
});
afterEach(() => jest.useRealTimers());

function reveal(
  extra: Partial<React.ComponentProps<typeof UnlockReveal>> = {},
) {
  const onStamp = jest.fn();
  const onRevealed = jest.fn();
  return {
    onStamp,
    onRevealed,
    ui: (
      <UnlockReveal
        foil
        tier="rare"
        image="data:image/jpeg;base64,/9j/C"
        title="Dune"
        binding="oxblood"
        onStamp={onStamp}
        onRevealed={onRevealed}
        {...extra}
      />
    ),
  };
}

test('it charges with ticks, opens, then stamps once and hands over', async () => {
  const { ui, onStamp, onRevealed } = reveal();
  await render(ui);
  expect(screen.getByTestId('unlock-rim')).toBeTruthy();
  expect(onStamp).not.toHaveBeenCalled();
  // Three ticks while it charges.
  await act(async () => {
    jest.advanceTimersByTime(CHARGE_MS - 1);
  });
  expect(jest.mocked(trigger).mock.calls.length).toBeGreaterThanOrEqual(3);
  expect(onStamp).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(1 + 250);
  });
  expect(onStamp).toHaveBeenCalledTimes(1);
  expect(onStamp).toHaveBeenCalledWith('rare');
  expect(screen.getByText('Rare')).toBeTruthy();
  expect(onRevealed).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(1100);
  });
  expect(onRevealed).toHaveBeenCalledTimes(1);
  expect(onStamp).toHaveBeenCalledTimes(1);
});

test('a screen that re-renders mid-charge does not restart it', async () => {
  const first = reveal();
  const { rerender } = await render(first.ui);
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  await rerender(reveal().ui);
  await act(async () => {
    jest.advanceTimersByTime(CHARGE_MS - 300 + 250);
  });
  expect(first.onStamp).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  expect(screen.getByText('Rare')).toBeTruthy();
});

test('Use this cover and Keep current show when nothing hands over', async () => {
  const { ui } = reveal({ onRevealed: undefined });
  await render(ui);
  await act(async () => {
    jest.advanceTimersByTime(CHARGE_MS + 250);
  });
  expect(screen.getByRole('button', { name: 'Use this cover' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Keep the old one' })).toBeTruthy();
});

describe('with Reduce Motion', () => {
  test('it stamps at once, still with the haptic, and never charges', async () => {
    const reanimated = require('react-native-reanimated');
    const spy = jest
      .spyOn(reanimated, 'useReducedMotion')
      .mockReturnValue(true);
    const { ui, onStamp } = reveal();
    await render(ui);
    expect(onStamp).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Rare')).toBeTruthy();
    expect(jest.mocked(triggerPattern)).toHaveBeenCalled();
    spy.mockRestore();
  });
});
