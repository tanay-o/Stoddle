// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SLOT, WheelPicker, slotOpacity } from '../../src/ui/WheelPicker';

const values = [5, 10, 15, 20, 25, 30];

test('five show: the middle, two fading on each side, and nothing further', () => {
  expect(slotOpacity(0)).toBe(1);
  expect(slotOpacity(1)).toBeCloseTo(0.45);
  expect(slotOpacity(2)).toBeCloseTo(0.2);
  expect(slotOpacity(3)).toBe(0);
  expect(slotOpacity(20)).toBe(0);
});

test('tapping the chosen number lets you type one, kept in range', async () => {
  const onChange = jest.fn();
  await render(
    <WheelPicker
      value={15}
      values={values}
      onChange={onChange}
      label="Minutes"
      typeRange={[1, 1440]}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('15')));
  const field = screen.getByTestId('wheel-picker-typed');
  await act(() => fireEvent.changeText(field, '42'));
  expect(onChange).toHaveBeenLastCalledWith(42);
  await act(() => fireEvent.changeText(field, '9999'));
  await act(() => fireEvent(field, 'blur'));
  expect(onChange).toHaveBeenLastCalledWith(1440);
  expect(screen.queryByTestId('wheel-picker-typed')).toBeNull();
});

test('a screen reader moves it a stop at a time', async () => {
  const onChange = jest.fn();
  await render(
    <WheelPicker
      value={15}
      values={values}
      onChange={onChange}
      label="Minutes"
    />,
  );
  const wheel = screen.getByRole('adjustable', { name: 'Minutes' });
  await act(() =>
    fireEvent(wheel, 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    }),
  );
  expect(onChange).toHaveBeenCalledWith(20);
});

test('landing on a row chooses it', async () => {
  const onChange = jest.fn();
  await render(
    <WheelPicker
      value={15}
      values={values}
      onChange={onChange}
      label="Minutes"
    />,
  );
  await act(() =>
    fireEvent(screen.getByTestId('wheel-picker'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 4 * SLOT } },
    }),
  );
  expect(onChange).toHaveBeenCalledWith(25);
});
