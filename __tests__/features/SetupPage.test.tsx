// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { trigger } from 'react-native-haptic-feedback';

import { SetupPage } from '../../src/features/onboarding/SetupPage';
import { setHapticsEnabled } from '../../src/ui/haptics';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

test('each step of setup is felt once: on, past and back', async () => {
  setHapticsEnabled(true);
  jest.mocked(trigger).mockClear();
  const did = { next: jest.fn(), skip: jest.fn(), back: jest.fn() };
  await render(
    <SetupPage
      title="A question"
      onNext={did.next}
      skip="Not now"
      onSkip={did.skip}
      onBack={did.back}
    />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
  await fireEvent.press(screen.getByRole('button', { name: /back/i }));
  expect(jest.mocked(trigger).mock.calls.map(call => call[0])).toEqual([
    'impactLight',
    'soft',
    'soft',
  ]);
  for (const done of Object.values(did)) expect(done).toHaveBeenCalledTimes(1);
});
