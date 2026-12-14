// SPDX-License-Identifier: AGPL-3.0-or-later
/** Where a view is in the window, for motion that crosses screens. */
import type { ComponentRef } from 'react';
import type { View } from 'react-native';

import type { Rect } from '../domain/coverFlight';

/** Gives up after this long, so a view that never reports (tests, no layout yet) never blocks. */
export const MEASURE_GIVE_UP_MS = 300;

/** The view's place in the window, or null where it can't be measured. */
export function measureInWindow(
  view: ComponentRef<typeof View> | null | undefined,
): Promise<Rect | null> {
  return new Promise(resolve => {
    if (!view || typeof view.measureInWindow !== 'function') {
      resolve(null);
      return;
    }
    const late = setTimeout(() => resolve(null), MEASURE_GIVE_UP_MS);
    view.measureInWindow((x, y, width, height) => {
      clearTimeout(late);
      resolve(width > 0 ? { x, y, width, height } : null);
    });
  });
}
