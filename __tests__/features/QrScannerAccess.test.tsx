// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { QrScanner } from '../../src/features/scan/QrScanner';

const mockPermission = {
  hasPermission: false,
  canRequestPermission: true,
  requestPermission: jest.fn(),
};

jest.mock('react-native-vision-camera', () => ({
  Camera: 'Camera',
  useCameraDevice: () => ({ id: 'back' }),
  useCameraPermission: () => mockPermission,
}));
jest.mock('../../src/features/scan/qrOutput', () => ({
  useQrOutput: () => ({}),
}));
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  // The push ends at once, so the camera starts.
  useNavigation: () => ({
    addListener: (_: string, handler: (e: unknown) => void) => {
      handler({ data: { closing: false } });
      return () => {};
    },
  }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const WHY = 'Stoddle uses the camera to scan a code.';

const renderScanner = () =>
  render(
    <QrScanner
      onCode={() => {}}
      onError={() => {}}
      active
      busy={false}
      permissionText={WHY}
    >
      {null}
    </QrScanner>,
  );

beforeEach(() => jest.clearAllMocks());

test('before iOS has asked, the only button is Continue, and it opens the system’s question', async () => {
  mockPermission.canRequestPermission = true;
  await renderScanner();
  expect(screen.getByText('Stoddle needs the camera')).toBeTruthy();
  expect(screen.getByText(WHY)).toBeTruthy();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByText(/Allow/)).toBeNull();
  await act(() => fireEvent.press(screen.getByText('Continue')));
  expect(mockPermission.requestPermission).toHaveBeenCalled();
});

test('once refused, it says access is off and opens Settings', async () => {
  mockPermission.canRequestPermission = false;
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await renderScanner();
  expect(screen.getByText("Stoddle can't use the camera")).toBeTruthy();
  expect(
    screen.getByText(`${WHY} You can allow it in Settings.`),
  ).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Open Settings')));
  expect(open).toHaveBeenCalled();
});
