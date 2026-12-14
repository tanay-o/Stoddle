// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * When the open dial shows a tab's sub-gems. The fan opens without them: the thumb must rest on a
 * tab's gem for `ms` first (or long-press it in the tapped-open fan). Once one tab's have come out,
 * every tab the thumb moves onto shows its own at once, until the fan closes (`reset`).
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { OUTER } from '../domain/dial';

export interface SubGemDwell {
  /** The thumb now lights `index`: a tab (0 to OUTER-1), -1 for none, or OUTER+i for an outer gem. */
  lit(index: number): void;
  /** Reveal `tab` now (a long-press in the tap-opened fan). */
  reveal(tab: number): void;
  /** The fan closed or reopened: cancel any timer and forget the reveal. */
  reset(): void;
}

/** `onReveal(tab, first)`: `first` is true for the reveal that a hold earned. */
export function useSubGemDwell(
  ms: number,
  onReveal: (tab: number, first: boolean) => void,
): SubGemDwell {
  const revealRef = useRef(onReveal);
  revealRef.current = onReveal;
  const revealed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  return useMemo<SubGemDwell>(
    () => ({
      lit(index) {
        if (index >= OUTER) return;
        cancel();
        if (index < 0) return;
        if (revealed.current) {
          revealRef.current(index, false);
          return;
        }
        timer.current = setTimeout(() => {
          timer.current = null;
          revealed.current = true;
          revealRef.current(index, true);
        }, ms);
      },
      reveal(tab) {
        cancel();
        const first = !revealed.current;
        revealed.current = true;
        revealRef.current(tab, first);
      },
      reset() {
        cancel();
        revealed.current = false;
      },
    }),
    [ms, cancel],
  );
}
