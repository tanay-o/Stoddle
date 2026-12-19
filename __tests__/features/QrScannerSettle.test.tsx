// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import { QrScanner } from '../../src/features/scan/QrScanner';

let mockEnd: ((e: { data: { closing: boolean } }) => void) | null = null;

jest.mock('react-native-vision-camera', () => ({
  Camera: (props: object) =>
    require('react').createElement('View', { testID: 'camera', ...props }),
  useCameraDevice: () => ({ id: 'back', hasTorch: true }),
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

const renderScanner = () =>
  render(
    <QrScanner
      onCode={() => {}}
      onError={() => {}}
      active
      busy={false}
      permissionText="Why"
    >
      {null}
    </QrScanner>,
  );

beforeEach(() => {
  mockEnd = null;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('the camera waits for the screen to finish sliding in', async () => {
  await renderScanner();
  expect(screen.getByTestId('camera').props.isActive).toBe(false);
  await act(() => mockEnd?.({ data: { closing: false } }));
  expect(screen.getByTestId('camera').props.isActive).toBe(true);
});

test('the screen sliding away does not start the camera', async () => {
  await renderScanner();
  await act(() => mockEnd?.({ data: { closing: true } }));
  expect(screen.getByTestId('camera').props.isActive).toBe(false);
});

test('without a transition, the camera still starts after a moment', async () => {
  await renderScanner();
  await act(() => jest.advanceTimersByTime(600));
  expect(screen.getByTestId('camera').props.isActive).toBe(true);
});

test('scanning a circle code has no light button or tap to focus, as before', async () => {
  await renderScanner();
  expect(screen.queryByLabelText('Turn on the light')).toBeNull();
  expect(screen.getByTestId('camera').props.enableNativeTapToFocusGesture).toBe(
    false,
  );
});
