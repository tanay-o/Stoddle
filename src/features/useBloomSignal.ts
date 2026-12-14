// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The earning waiting to show on the nav dial. It is taken from the store only while the dial can
 * be seen at rest (`ready`: not hidden by the keyboard, Chat or a full-size cover, not open, not
 * under the launch reveal); until then it waits there, and earnings close together merge. One shows
 * for `SIGNAL_MS`, with a light haptic and its words announced. A dial that stops being ready puts
 * it away. Celebrations off: it is taken and dropped, with no haptic.
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useAppearance } from '../stores/appearance';
import { useBloom } from '../stores/bloom';
import { useWalkthroughs } from '../stores/walkthroughs';
import type { BloomNote } from '../stores/bloom';
import { haptics } from '../ui/haptics';

/** How long the dial shows an earning, from its glow starting to its icon being back. */
export const SIGNAL_MS = 1500;

export interface BloomSignal extends BloomNote {
  /** New for each signal, so its animations start over. */
  id: number;
}

export function noteText({ amount, reason }: BloomNote): string {
  return reason ? `+${amount} Bloom: ${reason}` : `+${amount} Bloom`;
}

export function useBloomSignal(ready: boolean): BloomSignal | null {
  const note = useBloom(state => state.note);
  const celebrations = useAppearance(state => state.celebrations);
  const [shown, setShown] = useState<BloomSignal | null>(null);
  const count = useRef(0);

  useEffect(() => {
    if (note === null || !ready || shown !== null) return;
    const taken = useBloom.getState().takeNote();
    if (taken === null) return;
    // The first Bloom earned after the basics opens its walkthrough (the store ignores earlier ones).
    useWalkthroughs
      .getState()
      .reach('firstBloom')
      .catch(() => {});
    if (!celebrations) return;
    haptics.bloomEarned();
    AccessibilityInfo.announceForAccessibility(noteText(taken));
    count.current += 1;
    setShown({ ...taken, id: count.current });
  }, [note, ready, shown, celebrations]);

  useEffect(() => {
    if (shown === null) return;
    const timer = setTimeout(() => setShown(null), SIGNAL_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  useEffect(() => {
    if (!ready) setShown(null);
  }, [ready]);

  return ready ? shown : null;
}
