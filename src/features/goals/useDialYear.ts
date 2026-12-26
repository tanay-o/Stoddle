// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The year on the dial (F22): from late December to the end of January it takes turns with the open
 * page's icon, 27 seconds each, until the year's goals are filled in (2026-12-26).
 */
import { useEffect, useState } from 'react';

import { DIAL_TURN_MS, dialYear, goalYear, hasGoals } from '../../domain/goals';
import { deviceTimeZone } from '../../stores/device';
import { useGoalsPage } from '../../stores/goalsPage';
import { useLibrary } from '../../stores/library';

export interface DialYear {
  year: number;
  /** The year's turn; otherwise the icon's. */
  showing: boolean;
}

export function useDialYear(): DialYear | null {
  const savedAt = useGoalsPage(state => state.savedAt);
  const handledFor = useGoalsPage(state => state.handledFor);
  const filled = useLibrary(state => hasGoals(state.goals));
  const now = (showing: boolean): DialYear | null => {
    const year = dialYear(Date.now(), deviceTimeZone());
    if (year === null) return null;
    // Last year's goals don't count: they are asked again in January.
    const answered =
      (handledFor ?? 0) >= goalYear(Date.now(), deviceTimeZone());
    return filled && answered ? null : { year, showing };
  };
  const [turn, setTurn] = useState(() => now(true));
  useEffect(() => {
    let showing = true;
    setTurn(now(showing));
    const timer = setInterval(() => {
      showing = !showing;
      setTurn(now(showing));
    }, DIAL_TURN_MS);
    return () => clearInterval(timer);
    // `now` reads the clock itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedAt, handledFor, filled]);
  return turn;
}
