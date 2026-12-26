// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The year on the dial (F22): from late December to the end of January it shows for 3 seconds, then
 * the open page's icon for 27, and so on, until the year's questions are finished. A swipe to
 * another tab ends the year's turn (2026-12-26).
 */
import { useEffect, useState } from 'react';

import {
  DIAL_ICON_MS,
  DIAL_YEAR_MS,
  dialYear,
  goalYear,
  hasGoals,
} from '../../domain/goals';
import { deviceTimeZone } from '../../stores/device';
import { useGoalsPage } from '../../stores/goalsPage';
import { useLibrary } from '../../stores/library';
import { useTabSwipe } from '../tabSwipe';

export interface DialYear {
  year: number;
  /** The year's turn; otherwise the icon's. */
  showing: boolean;
}

/** `ready` once the dial can be seen: the year's first turn waits for it. */
export function useDialYear(ready = true): DialYear | null {
  const loaded = useGoalsPage(state => state.loaded);
  const handledFor = useGoalsPage(state => state.handledFor);
  const finishedFor = useGoalsPage(state => state.finishedFor);
  const filled = useLibrary(state => hasGoals(state.goals));
  const starts = ready && loaded;
  const now = (showing: boolean): DialYear | null => {
    const year = dialYear(Date.now(), deviceTimeZone());
    if (year === null) return null;
    // Last year's answers don't count: they are asked again in January.
    const asked = goalYear(Date.now(), deviceTimeZone());
    const finished =
      (finishedFor ?? 0) >= asked || (filled && (handledFor ?? 0) >= asked);
    return finished ? null : { year, showing };
  };
  const [turn, setTurn] = useState(() => now(starts));
  useEffect(() => {
    if (!starts) {
      setTurn(now(false));
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const take = (showing: boolean) => {
      clearTimeout(timer);
      setTurn(now(showing));
      timer = setTimeout(
        () => take(!showing),
        showing ? DIAL_YEAR_MS : DIAL_ICON_MS,
      );
    };
    take(true);
    const swiped = useTabSwipe.subscribe((state, before) => {
      if (state.slide && !before.slide) take(false);
    });
    return () => {
      clearTimeout(timer);
      swiped();
    };
    // `now` reads the clock itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [starts, handledFor, finishedFor, filled]);
  return turn;
}
