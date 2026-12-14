// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Asks for one whole number above 0 in a small centred box: a book's page count before it goes to
 * Reading, or the yearly goal.
 */
import React from 'react';

import { TextPrompt } from './TextPrompt';

/** A whole number above 0, or null. */
export function parseWholeNumber(text: string): number | null {
  const value = Number(text);
  return text.trim() === '' || !Number.isInteger(value) || value <= 0
    ? null
    : value;
}

export function NumberPrompt({
  initial,
  ...props
}: {
  visible: boolean;
  heading: string;
  message: string;
  /** The field's label. */
  label: string;
  /** The save button's title. */
  action: string;
  /** Shown when the number isn't a whole number above 0. */
  invalid: string;
  initial?: number | null;
  /** A plain button that clears the value, such as Remove goal. */
  clear?: { title: string; onPress: () => Promise<void> };
  onCancel: () => void;
  onSave: (value: number) => Promise<void>;
}) {
  return (
    <TextPrompt
      {...props}
      initial={initial ? String(initial) : ''}
      parse={parseWholeNumber}
      keyboardType="number-pad"
    />
  );
}
