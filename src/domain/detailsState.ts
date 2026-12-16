// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view's details bubble (0.10.0): whether a book's details and editions list are on the
 * phone, on their way, still to come (offline, or waiting for you to allow the lookup), or the
 * lookup failed and can be tried again. Since 0.11.0 it also says when lookups are off, and when
 * a book was looked up but has no cover anywhere, so the cover can be found by its title alone or
 * photographed. Since 2026-12-16 it shows downloading while the book's edition covers download.
 */
import type { InternetChoice } from './look';

export type DetailsState =
  | 'have'
  | 'will'
  | 'downloading'
  | 'failed'
  /** Lookups are Never in Settings (0.11.0): nothing will download until they're allowed. */
  | 'off'
  /** Looked up, but no cover for this book anywhere (0.11.0): find it by title or photograph it. */
  | 'noCover';

export function detailsStatus(state: {
  hasDetails: boolean;
  hasEditions: boolean;
  /** The lookup is running now. */
  inFlight: boolean;
  online: boolean;
  consent: InternetChoice;
  /** The last lookup this launch came back with nothing or failed. */
  failed: boolean;
  /** The book wears a picture cover, not cloth. */
  hasCover: boolean;
  /** Covers among its editions that could be opened or worn. */
  editionCovers: number;
  /** Its locked edition covers download now (2026-12-16): the gem bounces with the box. */
  findingCovers?: boolean;
}): DetailsState {
  if (state.findingCovers) return 'downloading';
  if (state.hasDetails && state.hasEditions)
    return !state.hasCover && state.editionCovers === 0 ? 'noCover' : 'have';
  if (state.inFlight) return 'downloading';
  if (state.consent === 'never') return 'off';
  if (state.failed && state.online) return 'failed';
  return 'will';
}
