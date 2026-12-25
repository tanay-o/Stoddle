// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Adding and removing the Stoddle picks, asked the same way everywhere: an empty Shelf (add),
 * Settings → Reading (remove) and Settings' own picks button, which does both (1.1). Add says where
 * the books come from and asks where they go (1.2); then the Importing page shows while their covers
 * come, since none is on Shelf before its cover is. Render `sheet`.
 */
import React, { useMemo, useState } from 'react';
import { Image } from 'react-native';
import type { ReactElement } from 'react';

import { coversAllowed } from '../domain/look';
import { choosePicks, picksFrom, placePicks, planPicks } from '../domain/picks';
import type { PickPlace } from '../domain/picks';
import type { QuotedPick } from '../domain/quotedPicks';
import { useImporting } from '../stores/importing';
import { useLibrary } from '../stores/library';
import { useProfiles } from '../stores/profiles';
import { ActionSheet } from '../ui/ActionSheet';
import type { SheetTop } from '../ui/ActionSheet';
import { haptics } from '../ui/haptics';
import { LogIcon, QuoteIcon } from '../ui/icons';
import type { IconProps } from '../ui/icons';
import type { useConfirm } from '../ui/useConfirm';
import { explainLookupsOff, useLookupConsent } from './lookupConsent';

const NO_GENRES: readonly string[] = [];

/** The two places picks can go, said the same way in the menu and in setup. */
export const PICK_PLACES: readonly {
  place: PickPlace;
  title: string;
  detail: string;
  Icon: (props: IconProps) => ReactElement;
}[] = [
  {
    place: 'shelf',
    title: 'On their own shelf',
    detail:
      'A new shelf called Stoddle picks. Your other shelves stay as they are.',
    Icon: QuoteIcon,
  },
  {
    place: 'spread',
    title: 'Across your shelves',
    detail:
      "A few each on Reading now, Finished and Didn't finish, the rest on Want to read.",
    Icon: LogIcon,
  },
];

/** What adding them does, after where they come from. */
export const aboutPicks = (
  genres: readonly string[],
  chosen: readonly QuotedPick[],
): string =>
  `${picksFrom(
    genres,
    chosen,
  )} Each opens to a line from it. Their covers come from Open Library.`;

/** Adds them, and shows the Importing page until their covers have been tried. */
export async function addPicksNow(
  genres: readonly string[],
  place: PickPlace,
): Promise<void> {
  const { missingCovers } = await useLibrary.getState().addPicks(genres, place);
  if (missingCovers > 0) useImporting.getState().begin(false);
}

const FAN = { width: 128, height: 112 };
const fan = (line: string): SheetTop => ({
  picture: (
    <Image
      source={require('../ui/assets/picks-fan.png')}
      style={FAN}
      accessibilityElementsHidden
      importantForAccessibility="no"
      accessibilityIgnoresInvertColors
    />
  ),
  size: FAN,
  line,
});

export function usePicks(ask: ReturnType<typeof useConfirm>['ask']): {
  /** How many picks the reader hasn't touched: the ones Remove takes. */
  left: number;
  add: () => void;
  remove: () => void;
  sheet: React.ReactNode;
} {
  const books = useLibrary(state => state.books);
  const left = books.filter(b => b.pick).length;
  const consent = useLookupConsent();
  // Chosen from the active profile's genres (2026-12-16).
  const genres = useProfiles(state => state.active()?.genres ?? NO_GENRES);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<PickPlace>('shelf');
  /** The ones that aren't on Shelf already. */
  const coming = useMemo(() => {
    if (!open) return [];
    const chosen = choosePicks(genres);
    const titles = new Set(
      planPicks(books, placePicks(chosen, place), 0, () => '', place).add.map(
        ({ book }) => book.title,
      ),
    );
    return chosen.filter(pick => titles.has(pick.title));
  }, [open, genres, books, place]);
  const count = coming.length;

  return {
    left,
    // Their covers aren't bundled (Open Library's licence), and none shows without one: with
    // Internet on Never there is nothing to add.
    add: () => {
      if (!coversAllowed(consent.choice)) {
        explainLookupsOff();
        return;
      }
      setPlace('shelf');
      setOpen(true);
    },
    sheet: (
      <ActionSheet
        visible={open}
        title={
          count === 0
            ? 'You have them all'
            : `Add ${count} Stoddle ${count === 1 ? 'pick' : 'picks'}?`
        }
        top={fan('For you, from Stoddle')}
        message={
          count === 0
            ? 'Every Stoddle pick is on your shelf already.'
            : `${aboutPicks(
                genres,
                coming,
              )} They stay out of your stats until you read one, and you can remove them in Settings.`
        }
        actions={
          count === 0
            ? []
            : PICK_PLACES.map(each => ({
                title: each.title,
                detail: each.detail,
                Icon: each.Icon,
                chosen: place === each.place,
                radio: true,
                staysOpen: true,
                onPress: () => {
                  haptics.choose();
                  setPlace(each.place);
                },
              }))
        }
        confirm={
          count === 0
            ? undefined
            : {
                title: 'Add them',
                onPress: () => {
                  addPicksNow(genres, place).catch(error =>
                    console.warn('[picks]', error),
                  );
                },
              }
        }
        cancelTitle={count === 0 ? 'Close' : 'Not now'}
        onClose={() => setOpen(false)}
      />
    ),
    remove: () =>
      ask({
        message: `${left} ${
          left === 1 ? 'pick' : 'picks'
        } you haven't touched will go. Any you've read or changed stay.`,
        action: {
          title: 'Remove picks',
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
