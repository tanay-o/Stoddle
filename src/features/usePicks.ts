// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Adding and removing the Stoddle picks, asked the same way everywhere: an empty Shelf (add),
 * Settings → Reading (remove) and Settings' own picks button, which does both (1.1).
 */
import { coversAllowed } from '../domain/look';
import { choosePicks, picksMessage } from '../domain/picks';
import { PICKS_CATALOG } from '../domain/picksCatalog';
import { sweepCovers, useLibrary } from '../stores/library';
import { useProfiles } from '../stores/profiles';
import { useConfirm } from '../ui/useConfirm';
import { useLookupConsent } from './lookupConsent';

const NO_GENRES: readonly string[] = [];

export function usePicks(ask: ReturnType<typeof useConfirm>['ask']): {
  /** How many picks the reader hasn't touched: the ones Remove takes. */
  left: number;
  add: () => void;
  remove: () => void;
} {
  const left = useLibrary(state => state.books.filter(b => b.pick).length);
  const consent = useLookupConsent();
  // Curated from the active profile's genres (2026-12-16).
  const genres = useProfiles(state => state.active()?.genres ?? NO_GENRES);
  return {
    left,
    // Asks first, since it fills every shelf at once. Their covers aren't bundled (Open Library's
    // licence): the one cover run gets them on its own unless Internet is Never (2026-12-05).
    add: () =>
      ask({
        message: picksMessage(
          genres,
          choosePicks(genres, PICKS_CATALOG).length,
        ),
        action: {
          title: 'Add Books',
          onPress: () => {
            (async () => {
              const { missingCovers } = await useLibrary
                .getState()
                .addPicks(genres);
              if (missingCovers > 0 && coversAllowed(consent.choice))
                await sweepCovers();
            })().catch(error => console.warn('[picks]', error));
          },
        },
      }),
    remove: () =>
      ask({
        message: `${left} ${
          left === 1 ? 'pick' : 'picks'
        } you haven't touched will be removed. Books you've read or changed stay.`,
        action: {
          title: 'Remove Picks',
          destructive: true,
          onPress: () => {
            useLibrary
              .getState()
              .removePicks()
              .catch(error => console.warn('[picks]', error));
          },
        },
      }),
  };
}
