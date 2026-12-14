// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { LanguagePicker } from '../../src/features/onboarding/LanguagePicker';
import { toggled } from '../../src/stores/onboardingDraft';

function Picker({ start = [] }: { start?: string[] }) {
  const [selected, setSelected] = useState(start);
  return (
    <LanguagePicker
      selected={selected}
      onToggle={l => setSelected(s => toggled(s, l))}
    />
  );
}

const press = (label: string) =>
  act(() => fireEvent.press(screen.getByLabelText(label)));

test('the main languages show; the rest wait behind the arrow', async () => {
  await render(<Picker />);
  expect(screen.getByLabelText('English')).toBeTruthy();
  expect(screen.getByLabelText('मैथिली')).toBeTruthy();
  expect(screen.queryByLabelText('नेपाली')).toBeNull();
  expect(screen.queryByLabelText('Español')).toBeNull();

  await press('More languages');
  expect(screen.getByLabelText('नेपाली')).toBeTruthy();
  expect(screen.getByLabelText('Español')).toBeTruthy();

  await press('Fewer languages');
  expect(screen.queryByLabelText('Español')).toBeNull();
});

test('a chosen language from behind the arrow always shows', async () => {
  await render(<Picker start={['Español']} />);
  expect(screen.getByLabelText('Español')).toBeChecked();
  expect(screen.queryByLabelText('Français')).toBeNull();
});

test('unchoosing it keeps the button in place until the arrow is used', async () => {
  await render(<Picker start={['Español']} />);
  await press('Español');
  expect(screen.getByLabelText('Español')).not.toBeChecked();

  await press('More languages');
  await press('Fewer languages');
  expect(screen.queryByLabelText('Español')).toBeNull();
});

test('one chosen while open stays after closing', async () => {
  await render(<Picker />);
  await press('More languages');
  await press('नेपाली');
  await press('Fewer languages');
  expect(screen.getByLabelText('नेपाली')).toBeChecked();
});
