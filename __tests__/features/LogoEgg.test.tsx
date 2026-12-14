// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { LogoEgg } from '../../src/features/log/LogoEgg';

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const name = () =>
  screen.queryByText('Stoddle', { includeHiddenElements: true });

async function tapAfter(gaps: number[]) {
  for (const gap of gaps) {
    await wait(gap);
    await fireEvent.press(screen.getByTestId('log-logo'));
  }
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('one or two taps on the logo show nothing', async () => {
  await render(<LogoEgg />);
  await tapAfter([0, 100]);
  expect(name()).toBeNull();
});

test('three quick taps show the name, which then goes away', async () => {
  await render(<LogoEgg />);
  await tapAfter([0, 200, 200]);
  expect(name()).toBeTruthy();
  await wait(1900);
  expect(name()).toBeTruthy();
  await wait(200);
  expect(name()).toBeNull();
});

test('slow taps never add up to three', async () => {
  await render(<LogoEgg />);
  await tapAfter([0, 700, 700, 700]);
  expect(name()).toBeNull();
});
