// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { DialReadout, readoutSize } from '../../src/features/DialReadout';
import { type } from '../../src/ui/theme';

test('on a tab it is the tab’s name alone, large', async () => {
  await render(<DialReadout tab="Shelf" />);
  const name = screen.getByTestId('dial-readout-name');
  expect(name).toHaveTextContent('Shelf');
  expect(StyleSheet.flatten(name.props.style)).toMatchObject(type.title2);
  expect(screen.queryByTestId('dial-readout-tab')).toBeNull();
});

test('on a tab’s own gem it names the gem, with the tab smaller over it', async () => {
  await render(<DialReadout tab="Shelf" gem="Scan a book" />);
  expect(screen.getByTestId('dial-readout-name')).toHaveTextContent(
    'Scan a book',
  );
  const tab = screen.getByTestId('dial-readout-tab');
  expect(tab).toHaveTextContent('Shelf');
  const { scale } = readoutSize(Dimensions.get('window').fontScale);
  expect(StyleSheet.flatten(tab.props.style)).toMatchObject({
    ...type.subhead,
    bottom: Number(type.title2.lineHeight) * scale,
  });
});

test('it grows with the text size, up to half as large again', () => {
  expect(readoutSize(1)).toEqual({ scale: 1, height: 49 });
  expect(readoutSize(1.2).scale).toBe(1.2);
  expect(readoutSize(3)).toEqual({ scale: 1.5, height: 73.5 });
});
