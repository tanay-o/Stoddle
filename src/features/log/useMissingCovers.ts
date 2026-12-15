// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Books with no cover get one when Open Library has it: on Shelf, online, on their own under Ask
 * Each Time and Always Allow (2026-12-05, user's decision; it asked first under Ask until then),
 * and not at all under Never. Each time Shelf opens it asks again about books that found nothing,
 * once ten minutes have passed since their last try (2026-12-05, user's decision). Stoddle picks'
 * own covers come with them (2026-12-15). Launch, coming back online and the foreground are in
 * `attachMissingCovers`; all of them run `sweepCovers`.
 */
import { useEffect } from 'react';

import { coversAllowed } from '../../domain/look';
import { useAppearance } from '../../stores/appearance';
import {
  forgetStaleCoverTries,
  sweepCovers,
  useLibrary,
} from '../../stores/library';

/** `focused`: whether Shelf is on screen; each time it becomes true counts as opening Shelf. */
export function useMissingCovers(focused = true): void {
  const internet = useAppearance(state => state.internet);
  const coverless = useLibrary(
    state => state.books.filter(b => !state.covers[b.id]).length,
  );
  useEffect(() => {
    if (!focused || coverless === 0 || !coversAllowed(internet)) return;
    forgetStaleCoverTries(Date.now());
    sweepCovers().catch(failure => console.warn('[covers]', failure));
  }, [focused, coverless, internet]);
}
