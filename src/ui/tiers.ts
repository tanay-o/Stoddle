// SPDX-License-Identifier: AGPL-3.0-or-later
/** Each unlock rarity's colour: Common faded, Uncommon moss, Rare the accent, Legendary gilt. */
import type { Tier } from '../domain/unlocks';
import type { Palette } from './theme';

export function tierColor(colors: Palette, tier: Tier): string {
  switch (tier) {
    case 'common':
      return colors.faded;
    case 'uncommon':
      return colors.success;
    case 'rare':
      return colors.buckram;
    case 'legendary':
      return colors.gilt;
  }
}
