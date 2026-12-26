// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect } from 'react';

import { SLIDE_MS } from '../domain/edgeSwipe';
import { useTabSwipe } from './tabSwipe';

/** Past the slide's end, so a page still changing is never taken for one chosen on the dial. */
const CLEAR_AFTER_MS = SLIDE_MS + 250;

/** Clears the slide a swipe from the screen's edge asked for, once it is over. */
export function useSlide(): void {
  const slide = useTabSwipe(state => state.slide);
  useEffect(() => {
    if (!slide) return;
    const over = setTimeout(
      () => useTabSwipe.getState().setSlide(null),
      CLEAR_AFTER_MS,
    );
    return () => clearTimeout(over);
  }, [slide]);
}
