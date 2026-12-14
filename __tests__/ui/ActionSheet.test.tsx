// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * On iOS the sheet is a native modal, and a screen or sheet opened while it is still closing is
 * dropped. So a choice that opens something waits for `onDismissed`.
 */
import React, { useState } from 'react';
import { Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ActionSheet, DISMISS_FALLBACK_MS } from '../../src/ui/ActionSheet';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

function Harness({
  onChoose,
  onDismissed,
}: {
  onChoose: () => void;
  onDismissed: () => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <ActionSheet
      visible={open}
      actions={[{ title: 'Edit Book', onPress: onChoose }]}
      onClose={() => setOpen(false)}
      onDismissed={onDismissed}
    />
  );
}

const original = Platform.OS;
afterEach(() => {
  Platform.OS = original;
  jest.useRealTimers();
});

test('a choice runs first, then onDismissed once the sheet has closed', async () => {
  const order: string[] = [];
  await render(
    <Harness
      onChoose={() => order.push('choose')}
      onDismissed={() => order.push('dismissed')}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Edit Book')));
  expect(order).toEqual(['choose', 'dismissed']);
});

test('Cancel also reports the sheet gone, once', async () => {
  const dismissed = jest.fn();
  await render(<Harness onChoose={() => {}} onDismissed={dismissed} />);
  await act(() => fireEvent.press(screen.getByText('Cancel')));
  expect(dismissed).toHaveBeenCalledTimes(1);
});

test('if iOS never reports the close, onDismissed still runs, once, after the fallback', async () => {
  jest.useFakeTimers();
  const dismissed = jest.fn();
  // A sheet whose Modal never closes (as if iOS lost the dismiss).
  await render(
    <ActionSheet
      visible
      actions={[{ title: 'Edit Book', onPress: () => {} }]}
      onClose={() => {}}
      onDismissed={dismissed}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Edit Book')));
  expect(dismissed).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(DISMISS_FALLBACK_MS));
  expect(dismissed).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(DISMISS_FALLBACK_MS));
  expect(dismissed).toHaveBeenCalledTimes(1);
});

test('on Android it runs straight after the choice', async () => {
  Platform.OS = 'android';
  const order: string[] = [];
  await render(
    <ActionSheet
      visible
      actions={[{ title: 'Edit Book', onPress: () => order.push('choose') }]}
      onClose={() => {}}
      onDismissed={() => order.push('dismissed')}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Edit Book')));
  expect(order).toEqual(['choose', 'dismissed']);
});
