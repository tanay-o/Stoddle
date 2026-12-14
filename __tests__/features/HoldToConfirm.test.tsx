// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HoldToConfirm } from '../../src/ui/HoldToConfirm';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('holding for a second confirms', async () => {
  const onConfirm = jest.fn();
  await render(<HoldToConfirm label="Hold to renew" onConfirm={onConfirm} />);
  await act(async () => {
    fireEvent(screen.getByLabelText('Hold to renew'), 'pressIn');
    jest.advanceTimersByTime(1000);
  });
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test('letting go early does nothing', async () => {
  const onConfirm = jest.fn();
  await render(<HoldToConfirm label="Hold to renew" onConfirm={onConfirm} />);
  await act(async () => {
    fireEvent(screen.getByLabelText('Hold to renew'), 'pressIn');
    jest.advanceTimersByTime(500);
    fireEvent(screen.getByLabelText('Hold to renew'), 'pressOut');
    jest.advanceTimersByTime(1000);
  });
  expect(onConfirm).not.toHaveBeenCalled();
});

test('a screen reader can confirm at once', async () => {
  const onConfirm = jest.fn();
  await render(<HoldToConfirm label="Hold to renew" onConfirm={onConfirm} />);
  await act(async () => {
    fireEvent(screen.getByLabelText('Hold to renew'), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
  });
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test('a longer hold waits for all of it', async () => {
  const onConfirm = jest.fn();
  await render(
    <HoldToConfirm
      label="Hold to delete"
      holdMs={3000}
      ticks={12}
      danger
      onConfirm={onConfirm}
    />,
  );
  await act(async () => {
    fireEvent(screen.getByLabelText('Hold to delete'), 'pressIn');
    jest.advanceTimersByTime(2999);
  });
  expect(onConfirm).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(onConfirm).toHaveBeenCalledTimes(1);
});
