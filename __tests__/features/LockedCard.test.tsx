// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { trigger } from 'react-native-haptic-feedback';

import { LockedCard } from '../../src/features/log/LockedCard';
import { setHapticsEnabled } from '../../src/ui/haptics';

const onTap = jest.fn();
const onHoldStart = jest.fn();
const onHoldCancel = jest.fn();
const onUnlock = jest.fn();
const onHowToEarn = jest.fn();

function card(balance: number) {
  return (
    <LockedCard
      year={1965}
      onTap={onTap}
      onHoldStart={onHoldStart}
      onHoldCancel={onHoldCancel}
      onUnlock={onUnlock}
      bloom={{ balance, onHowToEarn }}
    />
  );
}

const tap = () =>
  act(() => fireEvent.press(screen.getByLabelText('Locked cover, 1965')));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  setHapticsEnabled(true);
});

afterEach(() => jest.useRealTimers());

describe('with too little Bloom', () => {
  test('it says what is needed and links to how to earn more', async () => {
    await render(card(12));
    expect(screen.getByText('You need 20 Bloom. You have 12.')).toBeTruthy();
    await act(() =>
      fireEvent.press(screen.getByRole('link', { name: 'How to earn more' })),
    );
    expect(onHowToEarn).toHaveBeenCalled();
  });

  test('a tap starts nothing and plays a short no, however many', async () => {
    await render(card(12));
    await tap();
    await tap();
    await tap();
    expect(onHoldStart).not.toHaveBeenCalled();
    expect(onUnlock).not.toHaveBeenCalled();
    expect(trigger).toHaveBeenCalledWith(
      'notificationError',
      expect.anything(),
    );
  });

  test('the Unlock action for a screen reader does nothing either', async () => {
    await render(card(12));
    await act(() =>
      fireEvent(
        screen.getByLabelText('Locked cover, 1965'),
        'accessibilityAction',
        { nativeEvent: { actionName: 'unlock' } },
      ),
    );
    expect(onUnlock).not.toHaveBeenCalled();
  });

  test('no haptic with the Haptics switch off', async () => {
    setHapticsEnabled(false);
    await render(card(12));
    await tap();
    expect(trigger).not.toHaveBeenCalled();
  });
});

describe('with enough Bloom', () => {
  test('three taps break it open: the first starts the cover, each says how many are left', async () => {
    await render(card(25));
    expect(screen.queryByText(/You need/)).toBeNull();
    expect(screen.queryByText(/Better odds/)).toBeNull();
    await tap();
    expect(onHoldStart).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenLastCalledWith(2);
    await tap();
    expect(onTap).toHaveBeenLastCalledWith(1);
    expect(onUnlock).not.toHaveBeenCalled();
    await tap();
    await act(() => jest.runAllTimers());
    expect(onUnlock).toHaveBeenCalledTimes(1);
    expect(onHoldCancel).not.toHaveBeenCalled();
  });

  test('left alone for 2 s, the cracks heal and it starts again', async () => {
    await render(card(25));
    await tap();
    await tap();
    await act(() => jest.advanceTimersByTime(2000));
    expect(onHoldCancel).toHaveBeenCalledTimes(1);
    await tap();
    expect(onTap).toHaveBeenLastCalledWith(2);
    expect(onUnlock).not.toHaveBeenCalled();
  });

  test('a screen reader unlocks it with one action', async () => {
    await render(card(25));
    await act(() =>
      fireEvent(
        screen.getByLabelText('Locked cover, 1965'),
        'accessibilityAction',
        { nativeEvent: { actionName: 'unlock' } },
      ),
    );
    expect(onUnlock).toHaveBeenCalled();
  });
});

test('the link is not inside the card the screen reader groups', async () => {
  await render(card(12));
  let node = screen.getByRole('link', { name: 'How to earn more' }).parent;
  while (node) {
    expect(node.props.accessibilityLabel).not.toBe('Locked cover, 1965');
    node = node.parent;
  }
});
