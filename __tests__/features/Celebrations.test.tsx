// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { triggerPattern } from 'react-native-haptic-feedback';

import { HAPTIC_PATTERNS } from '../../src/domain/celebrations';
import { Celebrations } from '../../src/features/Celebrations';
import { useAppearance } from '../../src/stores/appearance';
import { celebrate } from '../../src/stores/celebrate';
import { setHapticsEnabled } from '../../src/ui/haptics';

beforeEach(() => {
  jest.mocked(triggerPattern).mockClear();
  setHapticsEnabled(true);
  useAppearance.setState({ celebrations: true });
});

const confetti = () =>
  screen.queryByTestId('confetti', { includeHiddenElements: true }) !== null;

test('a finish plays its haptic and drops confetti', async () => {
  await render(<Celebrations />);
  expect(confetti()).toBe(false);
  await act(async () => celebrate('finished'));
  expect(triggerPattern).toHaveBeenCalledWith(
    HAPTIC_PATTERNS.finished,
    expect.anything(),
  );
  expect(confetti()).toBe(true);
});

test('a book added only plays its long haptic', async () => {
  await render(<Celebrations />);
  await act(async () => celebrate('bookAdded'));
  expect(triggerPattern).toHaveBeenCalledWith(
    HAPTIC_PATTERNS.bookAdded,
    expect.anything(),
  );
  expect(confetti()).toBe(false);
});

test('with Celebrations off there is no confetti; with Haptics off, no haptic', async () => {
  useAppearance.setState({ celebrations: false });
  setHapticsEnabled(false);
  await render(<Celebrations />);
  await act(async () => celebrate('goal'));
  expect(triggerPattern).not.toHaveBeenCalled();
  expect(confetti()).toBe(false);
});
