// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The colour of the dial's mist (user's decision 2026-12-14): on a nearby screen, red while
 * sync is off (2026-12-28) or Bluetooth stands in the way, amber while sync has failed or is
 * retrying, and green for a moment once it runs after either. Everywhere else, and when all is well, the usual mist.
 */
import { useEffect, useRef, useState } from 'react';

import { MIST_RECOVERED_MS } from '../domain/motionValues';
import { nextMistTone } from '../domain/syncHealth';
import type { SyncMistTone } from '../domain/syncHealth';
import { useSyncProblem } from '../stores/syncHealth';

export function useMistTone(nearby: boolean): SyncMistTone {
  const problem = useSyncProblem();
  const previous = useRef<'alarm' | 'struggle' | null>(null);
  const [lasting, setLasting] = useState(previous.current);
  const [recovered, setRecovered] = useState(false);

  useEffect(() => {
    const next = nextMistTone(previous.current, problem);
    previous.current = next.tone;
    setLasting(next.tone);
    if (!next.recovered) {
      if (next.tone) setRecovered(false);
      return;
    }
    setRecovered(true);
    const timer = setTimeout(() => setRecovered(false), MIST_RECOVERED_MS);
    return () => clearTimeout(timer);
  }, [problem]);

  if (!nearby) return 'normal';
  if (lasting) return lasting;
  return recovered ? 'recovered' : 'normal';
}
