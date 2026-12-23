// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Shelf's line while the rest of an import's covers download (1.1): how many, and about how long.
 * Tapping it opens the Importing page again.
 */
import React from 'react';

import { coversAllowed } from '../../domain/look';
import { useAppearance } from '../../stores/appearance';
import { importCounts, useImporting } from '../../stores/importing';
import type { Importing } from '../../stores/importing';
import { StatusLine } from '../../ui/StatusLine';
import {
  moreCoversLine,
  useClock,
  useHeldUp,
  useResume,
  useTimeLeft,
} from './importTime';

export function MoreCoversLine() {
  const now = useImporting(state => state.now);
  return now ? <Line now={now} /> : null;
}

function Line({ now }: { now: Importing }) {
  const { shelfDone, shelfTotal, restLeft } = importCounts(now);
  const left = shelfTotal - shelfDone + restLeft;
  const time = useClock(true);
  const { stuck } = useHeldUp(now, time);
  useResume();
  const allowed = useAppearance(state => coversAllowed(state.internet));
  const line = moreCoversLine(left, useTimeLeft(now, left, time), stuck);
  // Never: nothing more is coming.
  if (!line || !allowed) return null;
  return (
    <StatusLine
      text={line}
      busy={!stuck}
      bare
      chevron
      hint="Shows how your import is going"
      onPress={() => useImporting.getState().show()}
    />
  );
}
