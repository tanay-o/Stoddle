// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { LaunchReveal, useLaunchHandoff } from '../../src/ui/LaunchReveal';
import { palettes, ThemeChoiceProvider } from '../../src/ui/theme';
import type { ThemeName } from '../../src/domain/look';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the logo covers the app until it is ready, then gets out of the way', async () => {
  const view = await render(
    <LaunchReveal ready={false}>
      <Text>Home</Text>
    </LaunchReveal>,
  );
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(
    screen.getByTestId('launch-reveal', { includeHiddenElements: true }),
  ).toBeTruthy();

  await view.rerender(
    <LaunchReveal ready>
      <Text>Home</Text>
    </LaunchReveal>,
  );
  expect(
    screen.getByTestId('launch-reveal', { includeHiddenElements: true }),
  ).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(
    screen.queryByTestId('launch-reveal', { includeHiddenElements: true }),
  ).toBeNull();
  expect(screen.getByText('Home')).toBeTruthy();
});

test('a start-up failure keeps the logo and says what to do', async () => {
  await render(
    <LaunchReveal ready message="Restart the app to try again.">
      <Text>Home</Text>
    </LaunchReveal>,
  );
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(
    screen.getByTestId('launch-reveal', { includeHiddenElements: true }),
  ).toBeTruthy();
  // Unlike the plain logo, the message is read out by screen readers.
  expect(screen.getByText('Restart the app to try again.')).toBeTruthy();
});

function TakesTheLogo({ take }: { take: boolean }) {
  const { release, revealed } = useLaunchHandoff();
  React.useEffect(() => {
    if (take) release();
  }, [take, release]);
  return <Text>{revealed ? 'Welcome shown' : 'Welcome waiting'}</Text>;
}

test('on a first launch the layer waits for Welcome to take the logo, then goes at once', async () => {
  await render(
    <LaunchReveal ready handoff>
      <TakesTheLogo take />
    </LaunchReveal>,
  );
  expect(screen.getByText('Welcome waiting')).toBeTruthy();
  // No zoom: once shown for the minimum time, the layer leaves.
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
  expect(
    screen.queryByTestId('launch-reveal', { includeHiddenElements: true }),
  ).toBeNull();
  expect(screen.getByText('Welcome shown')).toBeTruthy();
});

test('if Welcome never takes the logo, the layer still goes', async () => {
  await render(
    <LaunchReveal ready handoff>
      <TakesTheLogo take={false} />
    </LaunchReveal>,
  );
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(
    screen.getByTestId('launch-reveal', { includeHiddenElements: true }),
  ).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(600);
  });
  expect(
    screen.queryByTestId('launch-reveal', { includeHiddenElements: true }),
  ).toBeNull();
});

test('the layer keeps the launch colours while the app is loading', async () => {
  const app = (theme: ThemeName) => (
    <ThemeChoiceProvider value={{ theme, accent: 'buckram' }}>
      <LaunchReveal ready={false}>
        <Text>Home</Text>
      </LaunchReveal>
    </ThemeChoiceProvider>
  );
  const view = await render(app('oldBook'));
  // The saved theme is read well before the app is ready.
  await view.rerender(app('sky'));
  const layer = screen.getByTestId('launch-reveal', {
    includeHiddenElements: true,
  });
  expect(StyleSheet.flatten(layer.props.style).backgroundColor).toBe(
    palettes.light.paper,
  );
});
