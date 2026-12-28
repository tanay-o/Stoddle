// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { CircleCodeScreen } from '../../src/features/circle/CircleCodeScreen';
import { JoinCircleScreen } from '../../src/features/home/JoinCircleScreen';
import { circleCode, inviteCode } from '../../src/domain/docs';
import { useCircle } from '../../src/stores/circle';
import { useCircles } from '../../src/stores/circles';
import { useIdentity } from '../../src/stores/identity';

let scan: (code: string | undefined) => void = () => {};

jest.mock('../../src/features/scan/qrOutput', () => ({
  useQrOutput: (onFrame: (frame: object) => void) => {
    scan = code =>
      onFrame({
        codes: code === undefined ? [] : [code],
        sharpness: null,
        brightness: null,
      });
    return {};
  },
}));
jest.mock('react-native-vision-camera', () => ({
  Camera: 'Camera',
  useCameraDevice: () => ({ id: 'back' }),
  useCameraPermission: () => ({
    hasPermission: true,
    canRequestPermission: true,
    requestPermission: jest.fn(),
  }),
}));
jest.mock('../../src/features/notices/openNotice', () => ({
  openNotice: jest.fn(),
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
jest.mock('react-native-qrcode-svg', () => {
  const { Text: QrText } = require('react-native');
  return ({ value }: { value: string }) => <QrText testID="qr">{value}</QrText>;
});

const code = { id: 'g1', name: 'Book Club', admins: ['off1admin'] };
const navigation = {
  popToTop: jest.fn(),
  getParent: () => ({ navigate: jest.fn() }),
};

async function showJoin() {
  await render(
    <JoinCircleScreen navigation={navigation as any} route={{} as any} />,
  );
}

beforeEach(() => {
  useIdentity.setState({ sync: 'on' });
  useCircles.setState({ circles: [], pendingJoin: null });
});

describe('Join a circle', () => {
  test('a circle code asks first, then sends the request', async () => {
    const requestJoin = jest.fn(async () => 'sent' as const);
    useCircles.setState({ requestJoin });
    await showJoin();
    await act(async () => scan(circleCode(code)));
    expect(screen.getByText('Book Club')).toBeTruthy();
    expect(requestJoin).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Ask to join'));
    expect(requestJoin).toHaveBeenCalledWith(code);
    expect(screen.getByText('Request sent')).toBeTruthy();
  });

  test("once an admin adds you, it says you're in", async () => {
    useCircles.setState({ requestJoin: jest.fn(async () => 'sent' as const) });
    await showJoin();
    await act(async () => scan(circleCode(code)));
    await fireEvent.press(screen.getByText('Ask to join'));
    await act(async () => {
      useCircles.setState({
        circles: [
          {
            id: 'g1',
            name: 'Book Club',
            unread: 0,
            background: null,
            bookTitle: null,
            books: [],
            binding: 'plum',
          },
        ],
      });
    });
    expect(screen.getByText("You're in")).toBeTruthy();
    expect(screen.getByText('Open circle')).toBeTruthy();
  });

  test("a person's code explains what to scan instead", async () => {
    await showJoin();
    await act(async () => scan(inviteCode('off1friend')));
    expect(screen.getByText(/That's a person's code/)).toBeTruthy();
  });

  test('cancel goes back to scanning', async () => {
    await showJoin();
    await act(async () => scan(circleCode(code)));
    await fireEvent.press(screen.getByText('Cancel'));
    expect(
      screen.getByText("Point the camera at the circle's code."),
    ).toBeTruthy();
  });
});

describe('Circle code', () => {
  test('carries the circle and its admins, this phone first', async () => {
    useIdentity.setState({ address: 'off1me' });
    useCircles.setState({ activeCircleId: 'g1' });
    useCircle.setState({
      name: 'Book Club',
      members: [
        { address: 'off1other', name: 'Bo', role: 'admin' },
        { address: 'off1me', name: 'Ada', role: 'admin' },
        { address: 'off1member', name: 'Cy', role: 'member' },
      ] as never,
    });
    await render(<CircleCodeScreen />);
    expect(screen.getByTestId('qr').props.children).toBe(
      circleCode({
        id: 'g1',
        name: 'Book Club',
        admins: ['off1me', 'off1other'],
      }),
    );
    expect(screen.getByText(/Their request shows on Circles/)).toBeTruthy();
  });

  test('waits for members to sync before showing a code', async () => {
    useCircles.setState({ activeCircleId: 'g1' });
    useCircle.setState({ name: 'Book Club', members: [] });
    await render(<CircleCodeScreen />);
    expect(screen.getByText('Code not ready')).toBeTruthy();
    expect(screen.queryByTestId('qr')).toBeNull();
  });
});
