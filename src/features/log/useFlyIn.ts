// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How far a shelf's books still are from their places at the end of setup (1.2): 1 before the logo
 * opens, 0 once they have come in. 0 at any other time, and with Reduce Motion.
 */
import { useEffect, useState } from 'react';
import {
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { useEnding } from '../../stores/ending';
import { ease } from '../../ui/motion';

export const FLY_IN_MS = 900;

export function useFlyIn(): SharedValue<number> {
  const still = useReducedMotion();
  const [flies] = useState(
    () => !still && useEnding.getState().stage === 'cover',
  );
  const out = useSharedValue(flies ? 1 : 0);
  useEffect(() => {
    if (!flies) return undefined;
    const come = () => {
      out.value = withTiming(0, { duration: FLY_IN_MS, easing: ease.out });
    };
    // It may have opened between the first draw and here.
    if (useEnding.getState().stage !== 'cover') {
      come();
      return undefined;
    }
    const stop = useEnding.subscribe(({ stage }) => {
      if (stage === 'cover') return;
      stop();
      come();
    });
    return stop;
  }, [flies, out]);
  return out;
}
