// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ChipGrid } from '../../src/features/onboarding/ChipGrid';

test('a tap toggles; a selected chip is checked', async () => {
  const onToggle = jest.fn();
  await render(<ChipGrid items={['Fantasy', 'Poetry']} selected={['Poetry']} onToggle={onToggle} />);
  await fireEvent.press(screen.getByLabelText('Fantasy'));
  expect(onToggle).toHaveBeenCalledWith('Fantasy');
  expect(screen.getByLabelText('Poetry')).toBeChecked();
  expect(screen.getByLabelText('Fantasy')).not.toBeChecked();
});

test('at max, another chip refuses', async () => {
  const onToggle = jest.fn();
  await render(
    <ChipGrid items={['A', 'B', 'C']} selected={['A', 'B']} onToggle={onToggle} max={2} />,
  );
  await fireEvent.press(screen.getByLabelText('C'));
  expect(onToggle).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('A'));
  expect(onToggle).toHaveBeenCalledWith('A');
});

test('labels replace the shown text', async () => {
  await render(
    <ChipGrid items={['ebook']} selected={[]} onToggle={() => {}} labels={{ ebook: 'E-book' }} />,
  );
  expect(screen.getByLabelText('E-book')).toBeTruthy();
  expect(screen.queryByLabelText('ebook')).toBeNull();
});
