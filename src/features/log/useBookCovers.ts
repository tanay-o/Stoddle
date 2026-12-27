// SPDX-License-Identifier: AGPL-3.0-or-later
/** A book's opened covers, and whether one of its editions is still to be opened (1.2). */
import { useMemo } from 'react';

import { openLibraryLanguage } from '../../domain/bookLookup';
import { coverLeft, lockedEditions } from '../../domain/unlocks';
import { useAppearance } from '../../stores/appearance';
import { deviceLocale } from '../../stores/device';
import { useUnlocks } from '../../stores/unlocks';

export function useBookCovers(id: string) {
  const lookupsNever = useAppearance(state => state.internet === 'never');
  const editions = useUnlocks(state => state.editions[id]);
  const allUnlocks = useUnlocks(state => state.unlocks);
  const ahead = useUnlocks(state => state.ahead);
  const covers = useMemo(
    () => allUnlocks.filter(u => u.bookId === id),
    [allUnlocks, id],
  );
  const canOpen = useMemo(
    () =>
      coverLeft(
        lockedEditions(
          editions ?? [],
          new Set(covers.map(u => u.coverId)),
          openLibraryLanguage(deviceLocale()),
        ),
        {
          ready: new Set(ahead.ready[id] ?? []),
          tried: new Set([...ahead.downloaded, ...ahead.missing]),
        },
        !lookupsNever,
      ),
    [editions, covers, ahead, id, lookupsNever],
  );
  return { covers, editions, canOpen };
}
