// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render } from '@testing-library/react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { useWalkthroughVisit } from '../../src/features/walkthrough/useWalkthroughVisit';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { useLogPage } from '../../src/stores/logPage';
import { useHowWasIt } from '../../src/stores/howWasIt';
import { useWalkthroughs } from '../../src/stores/walkthroughs';

const keyboard = (isVisible: boolean) =>
  jest
    .mocked(useKeyboardState)
    .mockImplementation(((select: (s: unknown) => unknown) =>
      select({ isVisible })) as never);

function Screen() {
  useWalkthroughVisit('LogHome');
  return null;
}

beforeEach(() => {
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({ ...NEW_MEMORY, loaded: true });
  useLogPage.setState({ open: null });
});

afterEach(() => keyboard(false));

test('visit waits while the keyboard is up and runs when it goes', async () => {
  keyboard(true);
  const view = await render(<Screen />);
  expect(useWalkthroughs.getState().active).toBeNull();
  keyboard(false);
  await view.rerender(<Screen />);
  expect(useWalkthroughs.getState().active).toBe('basics');
});

test('visit waits while Log reading is open over the screen', async () => {
  await act(async () => {
    useLogPage.setState({ open: { bookId: 'b1', at: 0 } as never });
  });
  await render(<Screen />);
  expect(useWalkthroughs.getState().active).toBeNull();
  await act(async () => {
    useLogPage.setState({ open: null });
  });
  expect(useWalkthroughs.getState().active).toBe('basics');
});

test('visit waits until the memory is loaded', async () => {
  useWalkthroughs.setState({ loaded: false });
  await render(<Screen />);
  expect(useWalkthroughs.getState().active).toBeNull();
  await act(async () => {
    useWalkthroughs.setState({ loaded: true });
  });
  expect(useWalkthroughs.getState().active).toBe('basics');
});

test('visit waits while How was it? asks about a session', async () => {
  await act(async () => {
    useHowWasIt.setState({ request: { sessionId: 's1' } as never });
  });
  await render(<Screen />);
  expect(useWalkthroughs.getState().active).toBeNull();
  await act(async () => {
    useHowWasIt.setState({ request: null });
  });
  expect(useWalkthroughs.getState().active).toBe('basics');
});
