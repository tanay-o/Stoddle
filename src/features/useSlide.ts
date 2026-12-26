// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect } from 'react';

import { SLIDE_MS } from '../domain/edgeSwipe';
import { useTabSwipe } from './tabSwipe';
import type { Slide } from './tabSwipe';

/** Past the slide's end, so the page that left is put away before it goes back to fading. */
const CLEAR_AFTER_MS = SLIDE_MS + 250;

/** The slide a swipe from the screen's edge asked for, until it is over. */
export function useSlide(): Slide | null {
  const slide = useTabSwipe(state => state.slide);
  useEffect(() => {
    if (!slide) return;
    const over = setTimeout(
      () => useTabSwipe.getState().setSlide(null),
      CLEAR_AFTER_MS,
    );
    return () => clearTimeout(over);
  }, [slide]);
  return slide;
}
