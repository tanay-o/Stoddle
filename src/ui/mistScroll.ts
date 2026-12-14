// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Tells the mist behind the dial (`DialMist`) how far a page scrolls, up or down, so it clears at
 * the same speed, and when the page has stopped, so it can gather again. Every vertical scroll view
 * on a screen with the dial reports here; `PageScroll` does it by itself.
 */
import { useCallback, useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/** How long a page is still before the mist starts to gather. */
export const MIST_STILL_MS = 300;
/** How often a scroll view reports, so the mist keeps up with the thumb. */
export const MIST_THROTTLE = 16;

/** Points scrolled since the last report, or the page has stopped. */
export type MistSignal = number | 'still';

const listeners = new Set<(signal: MistSignal) => void>();
const emit = (signal: MistSignal) => listeners.forEach(run => run(signal));

/** Takes a scroll view's offset. For one that already reads its own; others use `useMistScroll`. */
export function useMistScrollAt(): (y: number) => void {
  const page = useRef<{
    last: number;
    /**
     * The highest it has rested. Not always 0: an iPhone page under a see-through header rests at
     * minus the header's height. Unknown until it first moves.
     */
    top: number | null;
    timer?: ReturnType<typeof setTimeout>;
  }>({ last: 0, top: null }).current;
  // The timer outlives the screen on purpose: leaving mid-scroll must still bring the mist back.
  return useCallback(
    (y: number) => {
      if (page.top === null) {
        page.top = y;
        page.last = y;
      }
      // Pulling down past the top isn't scrolling.
      const at = Math.max(page.top, y);
      const moved = Math.abs(at - page.last);
      page.last = at;
      if (moved > 0) emit(moved);
      clearTimeout(page.timer);
      page.timer = setTimeout(() => {
        page.top = Math.min(page.top ?? y, y);
        page.last = y;
        emit('still');
      }, MIST_STILL_MS);
    },
    [page],
  );
}

/** Spread on a vertical scroll view that has no `onScroll` of its own. */
export function useMistScroll() {
  const at = useMistScrollAt();
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) =>
      at(event.nativeEvent.contentOffset.y),
    [at],
  );
  return { onScroll, scrollEventThrottle: MIST_THROTTLE };
}

/** Runs `run` each time a page scrolls or stops. */
export function useMistSignal(run: (signal: MistSignal) => void): void {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    const listener = (signal: MistSignal) => latest.current(signal);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}
