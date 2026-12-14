// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import { QrScanner } from '../../src/features/scan/QrScanner';

let mockEnd: ((e: { data: { closing: boolean } }) => void) | null = null;

jest.mock('react-native-vision-camera', () => ({
  Camera: ({ isActive }: { isActive: boolean }) =>
    require('react').createElement('View', { testID: 'camera', isActive }),
  useCameraDevice: () => ({ id: 'back' }),
  useCameraPermission: () => ({
    hasPermission: true,
    canRequestPermission: true,
    requestPermission: jest.fn(),
  }),
}));
jest.mock('../../src/features/scan/qrOutput', () => ({
  useQrOutput: () => ({}),
}));
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  // Holds on to the push's end, for the test to fire.
  useNavigation: () => ({
    addListener: (_: string, handler: typeof mockEnd) => {
      mockEnd = handler;
      return () => {};
    },
  }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const renderScanner = (card: boolean) =>
  render(
    <QrScanner
      onCode={() => {}}
      onError={() => {}}
      active
      busy={false}
      permissionText="Why"
      card={card}
    >
      {null}
    </QrScanner>,
  );

beforeEach(() => {
  mockEnd = null;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test.each([true, false])(
  'the camera waits for the screen to finish sliding in (card %s)',
  async card => {
    await renderScanner(card);
    expect(screen.getByTestId('camera').props.isActive).toBe(false);
    await act(() => mockEnd?.({ data: { closing: false } }));
    expect(screen.getByTestId('camera').props.isActive).toBe(true);
  },
);

test('the screen sliding away does not start the camera', async () => {
  await renderScanner(true);
  await act(() => mockEnd?.({ data: { closing: true } }));
  expect(screen.getByTestId('camera').props.isActive).toBe(false);
});

test('without a transition, the camera still starts after a moment', async () => {
  await renderScanner(true);
  await act(() => jest.advanceTimersByTime(600));
  expect(screen.getByTestId('camera').props.isActive).toBe(true);
});
