// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Books with no cover get one when Open Library has it: on Shelf, online, on their own under Ask
 * Each Time and Always Allow (2026-12-05, user's decision; it asked first under Ask until then),
 * and not at all under Never. Each time Shelf opens it asks again about books that found nothing,
 * once ten minutes have passed since their last try (2026-12-05, user's decision). Coming back
 * online and the foreground are in `attachMissingCovers`.
 */
import { useEffect } from 'react';

import { bookLookup } from '../../data/bookLookup';
import { coversAllowed } from '../../domain/look';
import { useAppearance } from '../../stores/appearance';
import { forgetStaleCoverTries, useLibrary } from '../../stores/library';

/** `focused`: whether Shelf is on screen; each time it becomes true counts as opening Shelf. */
export function useMissingCovers(focused = true): void {
  const internet = useAppearance(state => state.internet);
  const coverless = useLibrary(
    state => state.books.filter(b => !b.pick && !state.covers[b.id]).length,
  );
  useEffect(() => {
    if (!focused || coverless === 0 || !coversAllowed(internet)) return;
    (async () => {
      if (
        !(await bookLookup()
          .online()
          .catch(() => false))
      )
        return;
      forgetStaleCoverTries(Date.now());
      if (useLibrary.getState().booksWithoutCover().length === 0) return;
      await useLibrary.getState().fetchMissingCovers();
    })().catch(failure => console.warn('[covers]', failure));
  }, [focused, coverless, internet]);
}
