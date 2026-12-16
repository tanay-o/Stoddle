// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reaches the walkthroughs' milestones from the stores, once, in MainTabs: the first book on
 * Reading now, the first friend, and the first time Log reading opens on screen (LogPage also reaches that
 * itself, before its own visit). The first Bloom is reached by `useBloomSignal`, and the third day
 * the app opens by the store's `load`.
 */
import { useEffect } from 'react';

import { useFriends } from '../../stores/friends';
import { useLibrary } from '../../stores/library';
import { useLogPage } from '../../stores/logPage';
import { useWalkthroughs } from '../../stores/walkthroughs';
import type { MilestoneKey } from '../../domain/walkthroughs';

function useReach(key: MilestoneKey, when: boolean): void {
  useEffect(() => {
    if (when)
      useWalkthroughs
        .getState()
        .reach(key)
        .catch(error => console.warn('[walkthroughs]', error));
  }, [key, when]);
}

export function useWalkthroughMilestones(): void {
  const reading = useLibrary(state =>
    state.books.some(book => book.status === 'reading'),
  );
  const friends = useFriends(state => state.friends.length > 0);
  // A page restored minimized (a waiting draft) hasn't been opened by anyone yet.
  const logOpen = useLogPage(state => state.open !== null && !state.minimized);
  useReach('firstBook', reading);
  useReach('firstFriend', friends);
  useReach('firstSession', logOpen);
}
