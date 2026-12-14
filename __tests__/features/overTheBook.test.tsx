// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view is a modal, and every screen pushed after a modal is one too
 * (`getModalRouteKeys` in native-stack). On iPhone such a screen's native header has no back
 * button, so a screen the book opens needs a way back of its own.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  BLOOM_OPTIONS,
  OVER_THE_BOOK,
  bloomListOptions,
} from '../../src/features/me/bloom/bloomOptions';
import { EDIT_BOOK_OPTIONS } from '../../src/features/log/bookViewOptions';
import { backHeader } from '../../src/ui/BackButton';

test('Bloom draws its own header, and opens over the book as the book view does', () => {
  expect(BLOOM_OPTIONS.headerShown).toBe(false);
  expect(
    bloomListOptions({ route: { params: { list: 'earn' } } }).headerShown,
  ).toBe(false);
  expect(OVER_THE_BOOK.presentation).toBe('containedTransparentModal');
});

test('Edit book draws its own header, and opens over the book as the book view does', () => {
  // A sheet left to native-stack covers the dial on iPhone, and its header had no way back.
  expect(EDIT_BOOK_OPTIONS.headerShown).toBe(false);
  expect(EDIT_BOOK_OPTIONS.presentation).toBe(OVER_THE_BOOK.presentation);
});

test('a header’s own back button goes back', async () => {
  const goBack = jest.fn();
  const { headerLeft } = backHeader({ goBack });
  await render(<>{headerLeft()}</>);
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(goBack).toHaveBeenCalled();
});
