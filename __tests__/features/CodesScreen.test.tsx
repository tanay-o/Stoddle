// SPDX-License-Identifier: AGPL-3.0-or-later
/** My code and Scan (1.2), and a circle's code. */
import React from 'react';
import Clipboard from '@react-native-clipboard/clipboard';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { CircleCodeScreen } from '../../src/features/circle/CircleCodeScreen';
import { CodesScreen } from '../../src/features/codes/CodesScreen';
import { useCircle } from '../../src/stores/circle';
import { useCircles } from '../../src/stores/circles';
import { useHello } from '../../src/stores/hello';
import { useIdentity } from '../../src/stores/identity';
import { useProfiles } from '../../src/stores/profiles';
import { inCeremony } from '../../src/ui/theme';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));
const mockCamera = jest.fn();
jest.mock('../../src/features/scan/QrScanner', () => {
  const { View } = require('react-native');
  return {
    QrScanner: ({ children, foot }: any) => {
      mockCamera();
      return (
        <View testID="camera">
          {children}
          {foot}
        </View>
      );
    },
    ScanMessage: () => null,
    ScanOutcome: () => null,
  };
});

const ADDRESS = 'off1-made-up';
const MAYA = { name: 'Maya', handle: 'maya', symbol: null, colour: 'ochre' };
beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({ address: ADDRESS, meshStatus: 'running' } as never);
  useProfiles.setState({ active: () => MAYA } as never);
});

test('your code: no camera behind it, and the address is copied but never shown', async () => {
  const onTitle = jest.fn();
  await render(
    <CodesScreen first="mine" onTitle={onTitle} onMessage={jest.fn()} />,
  );
  expect(screen.getByText('Maya')).toBeTruthy();
  expect(screen.getByText('@maya')).toBeTruthy();
  expect(screen.getByLabelText('Your code')).toBeTruthy();
  expect(screen.queryByText(ADDRESS)).toBeNull();
  expect(mockCamera).not.toHaveBeenCalled();
  await act(() => fireEvent.press(screen.getByLabelText('Copy address')));
  expect(Clipboard.setString).toHaveBeenCalledWith(ADDRESS);
  await act(() => fireEvent.press(screen.getByRole('tab', { name: 'Scan' })));
  expect(screen.getByTestId('camera')).toBeTruthy();
  expect(onTitle).toHaveBeenCalledWith('Scan');
  await act(() =>
    fireEvent.press(screen.getByRole('tab', { name: 'My code' })),
  );
  expect(screen.queryByTestId('camera')).toBeNull();
});

test('a circle’s code wears its painting, or else its colour', async () => {
  const circle = { id: 'c1', name: 'Sunday readers', binding: 'bottleGreen' };
  useCircle.setState({
    name: 'Sunday readers',
    members: [
      { address: ADDRESS, name: 'Maya', role: 'admin' },
      { address: 'off1-other', name: 'Lee', role: 'member' },
    ],
  } as never);
  useCircles.setState({ activeCircleId: 'c1', circles: [circle] } as never);
  await render(<CircleCodeScreen />);
  expect(screen.getByLabelText('2 readers')).toBeTruthy();
  expect(screen.getByLabelText("The code of Sunday readers")).toBeTruthy();
  expect(screen.getByText(/Their request shows on Circles/)).toBeTruthy();
  expect(screen.queryByTestId('code-painting')).toBeNull();
  await act(() =>
    useCircles.setState({
      circles: [{ ...circle, background: 8 }],
    } as never),
  );
  expect(screen.getByTestId('code-painting')).toBeTruthy();
});

test('a name the headline face lacks a letter of takes the text face', () => {
  expect(inCeremony('Zoë & Ana')).toBe(true);
  expect(inCeremony('Łucja')).toBe(false);
  expect(inCeremony('मीरा')).toBe(false);
});

test.each([true, false])('your code offers the switch only while hidden: visible %s', async visible => {
  useHello.setState({ visible });
  await render(
    <CodesScreen first="mine" onTitle={jest.fn()} onMessage={jest.fn()} />,
  );
  expect(screen.queryAllByLabelText('Let people nearby find me')).toHaveLength(
    visible ? 0 : 1,
  );
});
