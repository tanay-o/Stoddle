// SPDX-License-Identifier: AGPL-3.0-or-later
/** Round a cover that does nothing when tapped: holding it opens the book's Edit menu (1.2). */
import React from 'react';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { holdBook } from './holdBook';

export function HeldCover({
  bookId,
  label,
  style,
  children,
}: {
  /** The book on your shelf; without one the cover is only a picture. */
  bookId: string | null | undefined;
  label: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  if (!bookId) return <>{children}</>;
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={label}
      style={style}
      {...holdBook(bookId)}
    >
      {children}
    </Pressable>
  );
}
