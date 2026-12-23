// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { AccessibilityInfo } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { trigger } from 'react-native-haptic-feedback';

import { NavDial, resetDialIntro } from '../../src/features/NavDial';
import { INTRO } from '../../src/domain/dial';
import { DialPageGemsProvider } from '../../src/features/dialPageGems';
import { SIGNAL_MS } from '../../src/features/useBloomSignal';
import { useAppearance } from '../../src/stores/appearance';
import { useBloom } from '../../src/stores/bloom';
import { setHapticsEnabled } from '../../src/ui/haptics';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const announce = jest
  .spyOn(AccessibilityInfo, 'announceForAccessibility')
  .mockImplementation(() => {});

const keyboard = (isVisible: boolean) =>
  jest
    .mocked(useKeyboardState)
    .mockImplementation(((select: (s: unknown) => unknown) =>
      select({ isVisible })) as never);

const NAMES = ['Circles', 'Log', 'Events', 'Me'];

function dial({
  options = {},
  signalReady,
  intro,
}: { options?: object; signalReady?: boolean; intro?: boolean } = {}) {
  const routes = NAMES.map(name => ({ key: `${name}-key`, name }));
  const props = {
    state: { key: 'tabs-key', index: 1, routes, routeNames: NAMES },
    navigation: {
      emit: () => ({ defaultPrevented: false }),
      dispatch: () => {},
    },
    descriptors: Object.fromEntries(routes.map(r => [r.key, { options }])),
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as BottomTabBarProps;
  return (
    <GestureHandlerRootView>
      <DialPageGemsProvider>
        <NavDial
          {...props}
          badges={{}}
          plays={{}}
          signalReady={signalReady}
          intro={intro}
        />
      </DialPageGemsProvider>
    </GestureHandlerRootView>
  );
}

const earn = (amount: number, reason = '') =>
  act(async () => useBloom.setState({ note: { amount, reason } }));
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  keyboard(false);
  setHapticsEnabled(true);
  useAppearance.setState({ celebrations: true });
  useBloom.setState({ note: null });
});

afterEach(() => jest.useRealTimers());

test('an earning shows on the dial with a glow, a haptic and one announcement', async () => {
  await render(dial());
  expect(screen.queryByTestId('dial-bloom', hidden)).toBeNull();
  await earn(5);
  expect(screen.getByText('+5', hidden)).toBeTruthy();
  expect(screen.getByTestId('bloom-burst', hidden)).toBeTruthy();
  expect(useBloom.getState().note).toBeNull();
  expect(trigger).toHaveBeenCalledWith('impactLight', expect.anything());
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenCalledWith('+5 Bloom');
});

test('it goes after its time, and the next one follows', async () => {
  await render(dial());
  await earn(5);
  await earn(2);
  await wait(SIGNAL_MS - 100);
  expect(screen.getByText('+5', hidden)).toBeTruthy();
  await wait(150);
  expect(screen.getByText('+2', hidden)).toBeTruthy();
  await wait(SIGNAL_MS + 50);
  expect(screen.queryByTestId('dial-bloom', hidden)).toBeNull();
  expect(screen.queryByTestId('bloom-burst', hidden)).toBeNull();
});

test('while the keyboard is up it waits, then plays', async () => {
  keyboard(true);
  const view = await render(dial());
  await earn(1);
  expect(useBloom.getState().note).not.toBeNull();
  expect(trigger).not.toHaveBeenCalled();
  keyboard(false);
  await act(async () => view.rerender(dial()));
  expect(screen.getByText('+1', hidden)).toBeTruthy();
});

test('while a screen hides the dial it waits, then plays', async () => {
  const view = await render(
    dial({ options: { tabBarStyle: { display: 'none' } } }),
  );
  await earn(1);
  expect(useBloom.getState().note).not.toBeNull();
  await act(async () => view.rerender(dial()));
  expect(screen.getByText('+1', hidden)).toBeTruthy();
});

test('under the launch reveal it waits', async () => {
  const view = await render(dial({ signalReady: false }));
  await earn(2);
  expect(useBloom.getState().note).not.toBeNull();
  await act(async () => view.rerender(dial({ signalReady: true })));
  expect(screen.getByText('+2', hidden)).toBeTruthy();
});

test('opening the dial puts the signal away and offers the tabs', async () => {
  await render(dial());
  await earn(5);
  await act(async () =>
    fireEvent(screen.getByLabelText('Pages'), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    }),
  );
  expect(screen.queryByTestId('dial-bloom', hidden)).toBeNull();
  expect(screen.queryByTestId('bloom-burst', hidden)).toBeNull();
  expect(screen.getByRole('button', { name: 'Me' })).toBeTruthy();
});

test('with Celebrations off there is no signal and no haptic', async () => {
  useAppearance.setState({ celebrations: false });
  await render(dial());
  await earn(5);
  expect(screen.queryByTestId('dial-bloom', hidden)).toBeNull();
  expect(trigger).not.toHaveBeenCalled();
  expect(announce).not.toHaveBeenCalled();
  expect(useBloom.getState().note).toBeNull();
});

test('with Haptics off it shows without a haptic', async () => {
  setHapticsEnabled(false);
  await render(dial());
  await earn(5);
  expect(screen.getByText('+5', hidden)).toBeTruthy();
  expect(trigger).not.toHaveBeenCalled();
});

test('the welcome shows its number and announces its words', async () => {
  await render(dial());
  await earn(50, 'welcome');
  expect(screen.getByText('+50', hidden)).toBeTruthy();
  expect(announce).toHaveBeenCalledWith('+50 Bloom: welcome');
});

test('an earning waiting at launch is kept until the dial’s intro is over', async () => {
  resetDialIntro();
  useBloom.setState({ note: { amount: 2, reason: '' } });
  await render(dial({ intro: true }));
  expect(useBloom.getState().note).not.toBeNull();
  await wait(INTRO.doneAt + 50);
  expect(screen.getByText('+2', hidden)).toBeTruthy();
});
