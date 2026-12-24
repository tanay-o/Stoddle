// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert, Linking, Platform } from 'react-native';
import type { AlertButton } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import * as config from '../../src/config';
import { CrashReportScreen } from '../../src/features/me/CrashReportScreen';
import { SendFeedbackScreen } from '../../src/features/me/SendFeedbackScreen';
import { useCrashReport } from '../../src/stores/crashReport';

jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));
jest.mock('react-native-device-info', () => ({
  getVersion: () => '9.8.7',
  getBuildNumber: () => '65',
  getSystemVersion: () => '16',
  getBrand: () => 'google',
  getModel: () => 'Pixel 8',
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const os = Platform.OS;
let openURL: jest.SpyInstance;
let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  Platform.OS = os;
  jest.restoreAllMocks();
});

const press = (text: string) =>
  act(async () => {
    await fireEvent.press(screen.getByText(text));
  });
const bodyOf = (url: string) =>
  new URLSearchParams(url.slice(url.indexOf('?') + 1)).get('body');

describe('Send feedback', () => {
  test('on iPhone: Email and GitHub, and no Google Play', async () => {
    Platform.OS = 'ios';
    await render(<SendFeedbackScreen />);
    expect(screen.queryByText('Google Play')).toBeNull();

    await press('Email');
    const draft = openURL.mock.calls[0][0];
    expect(draft).toMatch(/^mailto:feedback@getdankat\.com\?/);
    expect(bodyOf(draft)).toMatch(
      /Stoddle 9\.8\.7 \(65\)\niOS 16, Google Pixel 8$/,
    );

    await press('GitHub');
    expect(openURL).toHaveBeenLastCalledWith(`${config.SOURCE_URL}/issues`);
  });

  test("on Android: Stoddle's page in the Play Store, or on the web without it", async () => {
    Platform.OS = 'android';
    await render(<SendFeedbackScreen />);
    await press('Google Play');
    expect(openURL.mock.calls).toEqual([
      [`market://details?id=${config.APP_ID}`],
    ]);

    openURL.mockClear().mockRejectedValueOnce(new Error('no store'));
    await press('Google Play');
    expect(openURL).toHaveBeenLastCalledWith(
      `https://play.google.com/store/apps/details?id=${config.APP_ID}`,
    );
  });

  test('once reviews are public, the row says so', async () => {
    Platform.OS = 'android';
    jest.replaceProperty(config, 'PLAY_REVIEWS_PUBLIC', true);
    await render(<SendFeedbackScreen />);
    expect(screen.getByText('Reviews there are public')).toBeTruthy();
  });

  test('during the closed test, the row says reviews are private', async () => {
    Platform.OS = 'android';
    jest.replaceProperty(config, 'PLAY_REVIEWS_PUBLIC', false);
    await render(<SendFeedbackScreen />);
    expect(screen.getByText('Private during the test')).toBeTruthy();
  });

  test('with no mail app, the address is shown and can be copied', async () => {
    openURL.mockRejectedValue(new Error('no mail app'));
    await render(<SendFeedbackScreen />);
    await press('Email');
    const [title, message, buttons] = alert.mock.calls[0];
    expect(title).toBe('No mail app');
    expect(message).toBe(
      'You can write to feedback@getdankat.com from anywhere.',
    );
    (buttons as AlertButton[]).find(b => b.text === 'Copy address')!.onPress!();
    expect(Clipboard.setString).toHaveBeenCalledWith('feedback@getdankat.com');
  });
});

describe('Crash report', () => {
  const goBack = jest.fn();
  const show = () =>
    render(
      <CrashReportScreen
        navigation={{ goBack } as never}
        route={{} as never}
      />,
    );
  beforeEach(() => useCrashReport.setState({ report: 'Error: & all' }));

  test('shows the exact words, which are the words the email holds', async () => {
    await show();
    expect(screen.getByText('Error: & all')).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
    await press('Email the report');
    expect(bodyOf(openURL.mock.calls[0][0])).toMatch(/\n\nError: & all$/);
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  test("Don't Send opens nothing, and leaving forgets the report", async () => {
    const view = await show();
    await press("Don't send");
    expect(openURL).not.toHaveBeenCalled();
    expect(goBack).toHaveBeenCalledTimes(1);
    await view.unmount();
    expect(useCrashReport.getState().report).toBeNull();
  });

  test('with no mail app the page stays, so the words can be copied', async () => {
    openURL.mockRejectedValue(new Error('no mail app'));
    await show();
    await press('Email the report');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(goBack).not.toHaveBeenCalled();
    expect(useCrashReport.getState().report).toBe('Error: & all');
  });
});
