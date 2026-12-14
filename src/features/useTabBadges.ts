// SPDX-License-Identifier: AGPL-3.0-or-later
/** The dial's numbers and dots now (`tabBadges.ts`): for the dial, and for Shelf's bell. */
import { useMemo } from 'react';

import { GEMS } from '../domain/gems';
import { useCircles } from '../stores/circles';
import { useDirect } from '../stores/direct';
import { activeMeetups, useEvents } from '../stores/events';
import { useDialGems } from '../stores/gems';
import { useLog } from '../stores/log';
import { useNotices } from '../stores/notices';
import { tabBadges } from './tabBadges';
import type { TabBadges } from './tabBadges';

const sumUnread = (rows: { unread: number }[]) =>
  rows.reduce((sum, row) => sum + row.unread, 0);

export function useTabBadges(): TabBadges {
  const notices = useNotices();
  const circleUnread = useCircles(state => sumUnread(state.circles));
  const directUnread = useDirect(state =>
    sumUnread(state.inbox.filter(row => row.kind === 'direct')),
  );
  const timerRunning = useLog(state => state.timer?.runningSince != null);
  const eventMode = useEvents(state => activeMeetups(state).length > 0);
  const dialGems = useDialGems();
  return useMemo(
    () =>
      tabBadges({
        notices,
        circleUnread,
        directUnread,
        timerRunning,
        eventMode,
        onDial: GEMS.filter(g => dialGems.includes(g.id)).map(g => g.route),
      }),
    [notices, circleUnread, directUnread, timerRunning, eventMode, dialGems],
  );
}
