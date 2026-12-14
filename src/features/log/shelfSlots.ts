// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where each book's cover sits on its shelf right now, so a book view closing can fly its cover
 * back to wherever that book has moved to since it opened.
 */
import type { ComponentRef } from 'react';
import type { View } from 'react-native';

import type { Rect } from '../../domain/coverFlight';
import { measureInWindow } from '../../ui/measure';

const slots = new Map<string, ComponentRef<typeof View>>();

/** A shelf keeps its covers here as they mount, and clears them as they go. */
export function setShelfSlot(
  id: string,
  view: ComponentRef<typeof View> | null,
): void {
  if (view) slots.set(id, view);
  else slots.delete(id);
}

/** The book's shelf cover in the window now, or null when it isn't on a shelf. */
export function measureShelfSlot(id: string): Promise<Rect | null> {
  return measureInWindow(slots.get(id));
}
