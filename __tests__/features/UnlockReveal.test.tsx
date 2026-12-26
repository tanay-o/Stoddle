// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { trigger, triggerPattern } from 'react-native-haptic-feedback';

import { CHARGE_MS, UnlockReveal } from '../../src/features/log/UnlockReveal';

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(trigger).mockClear();
  jest.mocked(triggerPattern).mockClear();
});
afterEach(() => jest.useRealTimers());

function reveal(
  extra: Partial<React.ComponentProps<typeof UnlockReveal>> = {},
) {
  const onRevealed = jest.fn();
  return {
    onRevealed,
    ui: (
      <UnlockReveal
        foil
        image="data:image/jpeg;base64,/9j/C"
        title="Dune"
        binding="oxblood"
        onRevealed={onRevealed}
        {...extra}
      />
    ),
  };
}

test('it charges with ticks, opens, is felt once and hands over', async () => {
  const opened = jest.mocked(triggerPattern);
  const { ui, onRevealed } = reveal();
  await render(ui);
  expect(screen.getByTestId('unlock-rim')).toBeTruthy();
  expect(opened).not.toHaveBeenCalled();
  // Three ticks while it charges.
  await act(async () => {
    jest.advanceTimersByTime(CHARGE_MS - 1);
  });
  expect(jest.mocked(trigger).mock.calls.length).toBeGreaterThanOrEqual(3);
  expect(opened).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(1 + 250);
  });
  expect(opened).toHaveBeenCalledTimes(1);
  expect(onRevealed).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(1100);
  });
  expect(onRevealed).toHaveBeenCalledTimes(1);
  expect(opened).toHaveBeenCalledTimes(1);
});

test('a screen that re-renders mid-charge does not restart it', async () => {
  const opened = jest.mocked(triggerPattern);
  const first = reveal();
  const { rerender } = await render(first.ui);
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  await rerender(reveal().ui);
  await act(async () => {
    jest.advanceTimersByTime(CHARGE_MS - 300 + 249);
  });
  expect(opened).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(opened).toHaveBeenCalledTimes(1);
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
  test('it opens at once, still with the haptic, and never charges', async () => {
    const reanimated = require('react-native-reanimated');
    const spy = jest
      .spyOn(reanimated, 'useReducedMotion')
      .mockReturnValue(true);
    const { ui } = reveal();
    await render(ui);
    expect(jest.mocked(triggerPattern)).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
