// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { WalkthroughOverlay } from '../../src/features/walkthrough/WalkthroughOverlay';
import {
  TARGET_WAIT_MS,
  WalkthroughTargetsProvider,
  useRegisterWalkthroughFan,
  useRegisterWalkthroughRect,
} from '../../src/features/walkthrough/targets';
import type { Rect } from '../../src/features/walkthrough/targets';
import type { WalkthroughId } from '../../src/domain/walkthroughs';
import { useWalkthroughs } from '../../src/stores/walkthroughs';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const next = jest.fn(async () => {});
const skip = jest.fn(async () => {});
const stopAll = jest.fn(async () => {});

function Targets({ rects }: { rects: Record<string, Rect> }) {
  const register = useRegisterWalkthroughRect();
  useEffect(() => {
    for (const [id, rect] of Object.entries(rects)) register(id, rect);
  }, [register, rects]);
  return null;
}

let windowHeight = 0;
function Window() {
  windowHeight = useWindowDimensions().height;
  return null;
}

const fan = jest.fn();
function Fan() {
  useRegisterWalkthroughFan(fan);
  return null;
}

async function show(id: WalkthroughId, step = 0, replaying = false) {
  await act(async () => {
    useWalkthroughs.setState({
      active: id,
      step,
      replaying,
      next,
      skip,
      stopAll,
    });
  });
}

async function mount(rects: Record<string, Rect> = {}) {
  return await render(
    <WalkthroughTargetsProvider>
      <Window />
      <Fan />
      <Targets rects={rects} />
      <WalkthroughOverlay />
    </WalkthroughTargetsProvider>,
  );
}

const DIAL: Rect = { x: 150, y: 1200, width: 80, height: 80 };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  useWalkthroughs.setState({ active: null, step: 0, replaying: false });
});

afterEach(async () => {
  await act(async () => {
    useWalkthroughs.setState({ active: null });
  });
  jest.useRealTimers();
});

test('renders nothing with no walkthrough', async () => {
  await mount({ dial: DIAL });
  expect(screen.queryByTestId('walkthrough-card')).toBeNull();
  expect(screen.queryByTestId('walkthrough-dim')).toBeNull();
});

test('shows the step\'s title, text and "1 of 5" for basics', async () => {
  await mount({ dial: DIAL });
  await show('basics');
  expect(screen.getByText('The dial')).toBeTruthy();
  expect(
    screen.getByText(
      'This is how you get around. Tap it to see every page, or hold and slide to one.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('1 of 5')).toBeTruthy();
  expect(
    screen.getByTestId('walkthrough-hole', { includeHiddenElements: true }),
  ).toBeTruthy();
});

test('Next calls next and the last step reads Done with No more tips', async () => {
  await mount({ dial: DIAL });
  await show('basics');
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(next).toHaveBeenCalledTimes(1);
  await show('basics', 4);
  expect(screen.getByText('5 of 5')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(next).toHaveBeenCalledTimes(2);
  await fireEvent.press(screen.getByRole('button', { name: 'No more tips' }));
  expect(stopAll).toHaveBeenCalledTimes(1);
});

test('Skip calls skip', async () => {
  await mount({ dial: DIAL });
  await show('basics');
  await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
  expect(skip).toHaveBeenCalledTimes(1);
});

test("a replay's last step has no No more tips", async () => {
  await mount();
  await show('basics', 4, true);
  expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'No more tips' })).toBeNull();
});

test('an unmeasured target centres the card after 1 s with no hole', async () => {
  await mount();
  await show('basics');
  expect(screen.queryByTestId('walkthrough-card')).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(TARGET_WAIT_MS);
  });
  expect(screen.getByTestId('walkthrough-card')).toBeTruthy();
  expect(
    screen.queryByTestId('walkthrough-hole', { includeHiddenElements: true }),
  ).toBeNull();
  expect(screen.getByTestId('walkthrough-dim')).toBeTruthy();
  expect(next).not.toHaveBeenCalled();
});

test('an unmeasured optional step moves on by itself after 1 s', async () => {
  await mount();
  await show('book', 2);
  await act(async () => {
    jest.advanceTimersByTime(TARGET_WAIT_MS);
  });
  expect(next).toHaveBeenCalledTimes(1);
});

test('the card is modal for screen readers', async () => {
  await mount({ dial: DIAL });
  await show('basics');
  expect(
    screen.getByTestId('walkthrough-card').props.accessibilityViewIsModal,
  ).toBe(true);
});

test('a fan step opens the fan through the registered opener and draws no dim', async () => {
  await mount({ dial: DIAL, fan: { x: 0, y: 600, width: 375, height: 600 } });
  await show('basics', 1);
  expect(fan).toHaveBeenLastCalledWith(true);
  expect(screen.getByText('Your pages')).toBeTruthy();
  expect(screen.queryByTestId('walkthrough-dim')).toBeNull();
  await show('basics', 2);
  expect(fan).toHaveBeenLastCalledWith(false);
});

test('a hole at the bottom puts the card just above it, with a tail, never over it', async () => {
  await mount({ dial: DIAL });
  await show('basics');
  const style = StyleSheet.flatten(
    screen.getByTestId('walkthrough-card').props.style,
  );
  expect(style.top).toBeUndefined();
  expect(typeof style.bottom).toBe('number');
  // The card's bottom edge sits a little above the hole (the dial, with its margin).
  const cardBottom = windowHeight - style.bottom;
  expect(cardBottom).toBeLessThanOrEqual(DIAL.y - 8);
  expect(cardBottom).toBeGreaterThan(DIAL.y - 40);
  expect(
    screen.getByTestId('walkthrough-tail', { includeHiddenElements: true }),
  ).toBeTruthy();
});

test('a hole near the top puts the card just below it', async () => {
  await mount({ dial: { x: 150, y: 100, width: 80, height: 80 } });
  await show('basics');
  const style = StyleSheet.flatten(
    screen.getByTestId('walkthrough-card').props.style,
  );
  expect(style.bottom).toBeUndefined();
  expect(style.top).toBeGreaterThanOrEqual(180 + 8);
  expect(style.top).toBeLessThan(180 + 40);
});

test('Skip and Next are matching buttons, and a centred card has no tail', async () => {
  await mount();
  await show('basics', 4);
  await act(async () => {
    jest.advanceTimersByTime(TARGET_WAIT_MS);
  });
  expect(
    screen.queryByTestId('walkthrough-tail', { includeHiddenElements: true }),
  ).toBeNull();
  await show('basics', 0);
  await act(async () => {
    jest.advanceTimersByTime(TARGET_WAIT_MS);
  });
  expect(
    screen.getAllByRole('button').map(b => b.props.accessibilityLabel),
  ).toEqual(expect.arrayContaining(['Skip', 'Next']));
});

test('a target measured below the window gets a centred card and no hole (the demo froze the app)', async () => {
  // Log reading's disc on the page the demo puts away, slid a window's height down.
  await mount({ 'disc.rings': { x: 40, y: 4000, width: 300, height: 300 } });
  await show('firstSession');
  expect(screen.getByText('Pages and minutes')).toBeTruthy();
  expect(
    screen.queryByTestId('walkthrough-hole', { includeHiddenElements: true }),
  ).toBeNull();
  expect(
    screen.queryByTestId('walkthrough-tail', { includeHiddenElements: true }),
  ).toBeNull();
  const style = StyleSheet.flatten(
    screen.getByTestId('walkthrough-card').props.style,
  );
  expect(style.top).toBeUndefined();
  expect(style.bottom).toBeUndefined();
});

test('a placed card whose drawn frame reaches past the window is centred instead', async () => {
  await mount({ dial: DIAL });
  await show('basics');
  expect(
    screen.getByTestId('walkthrough-tail', { includeHiddenElements: true }),
  ).toBeTruthy();
  await act(async () => {
    fireEvent(screen.getByTestId('walkthrough-card'), 'layout', {
      nativeEvent: {
        layout: { x: 20, y: windowHeight - 50, width: 300, height: 200 },
      },
    });
  });
  expect(
    screen.queryByTestId('walkthrough-tail', { includeHiddenElements: true }),
  ).toBeNull();
  const style = StyleSheet.flatten(
    screen.getByTestId('walkthrough-card').props.style,
  );
  expect(style.bottom).toBeUndefined();
});
