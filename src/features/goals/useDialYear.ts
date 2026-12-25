// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The year on the dial (F22): from late December to the end of January it takes turns with the open
 * page's icon, 27 seconds each. Saving goals starts it again with the year.
 */
import { useEffect, useState } from 'react';

import { DIAL_TURN_MS, dialYear } from '../../domain/goals';
import { deviceTimeZone } from '../../stores/device';
import { useGoalsPage } from '../../stores/goalsPage';

export interface DialYear {
  year: number;
  /** The year's turn; otherwise the icon's. */
  showing: boolean;
}

export function useDialYear(): DialYear | null {
  const savedAt = useGoalsPage(state => state.savedAt);
  const now = (showing: boolean): DialYear | null => {
    const year = dialYear(Date.now(), deviceTimeZone());
    return year === null ? null : { year, showing };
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
  }, [savedAt]);
  return turn;
}
