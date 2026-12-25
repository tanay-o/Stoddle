// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where each book's cover sits on its shelf right now, so a book view closing can fly its cover
 * back to wherever that book has moved to since it opened. A borrowed or lent book is on two
 * shelves: it goes to the one on screen.
 */
import type { ComponentRef } from 'react';
import { Dimensions } from 'react-native';
import type { View } from 'react-native';

import { backTarget } from '../../domain/coverFlight';
import type { Rect } from '../../domain/coverFlight';
import { measureInWindow } from '../../ui/measure';

const slots = new Map<string, Map<string, ComponentRef<typeof View>>>();

/** A shelf keeps its covers here as they mount, and clears them as they go. */
export function setShelfSlot(
  shelf: string,
  id: string,
  view: ComponentRef<typeof View> | null,
): void {
  const places = slots.get(id) ?? new Map();
  if (view) places.set(shelf, view);
  else places.delete(shelf);
  if (places.size > 0) slots.set(id, places);
  else slots.delete(id);
}

/** The book's shelf cover in the window now, or null when it isn't on a shelf. */
export async function measureShelfSlot(id: string): Promise<Rect | null> {
  const places = await Promise.all(
    [...(slots.get(id)?.values() ?? [])].map(view => measureInWindow(view)),
  );
  const found = places.filter((place): place is Rect => place !== null);
  const window = Dimensions.get('window');
  return (
    found.find(place => backTarget(place, window).kind === 'fly') ??
    found[0] ??
    null
  );
}
