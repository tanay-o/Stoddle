// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The bundled circle backgrounds' pictures, by number (0.11.0). The numbers, titles and artists
 * are in `domain/circleBackground`; a number with no picture here shows the circle's cloth.
 */
import type { ImageSourcePropType } from 'react-native';

const PICTURES: Record<number, ImageSourcePropType> = {
  1: require('../../assets/circles/circle-01.jpg'),
  2: require('../../assets/circles/circle-02.jpg'),
  3: require('../../assets/circles/circle-03.jpg'),
  4: require('../../assets/circles/circle-04.jpg'),
  5: require('../../assets/circles/circle-05.jpg'),
  6: require('../../assets/circles/circle-06.jpg'),
  7: require('../../assets/circles/circle-07.jpg'),
  8: require('../../assets/circles/circle-08.jpg'),
};

/** Each picture's size in pixels, so a painting can be placed before it has loaded (0.11.1). */
const SIZES: Record<number, { width: number; height: number }> = {
  1: { width: 1000, height: 809 },
  2: { width: 1000, height: 635 },
  3: { width: 1000, height: 774 },
  4: { width: 1000, height: 717 },
  5: { width: 1000, height: 618 },
  6: { width: 1000, height: 577 },
  7: { width: 1000, height: 616 },
  8: { width: 1000, height: 599 },
};

/** A picture's size in pixels; a landscape 1000 × 650 for a number this table doesn't have. */
export function backgroundSize(id: number): { width: number; height: number } {
  return SIZES[id] ?? { width: 1000, height: 650 };
}

/** The picture for a background number, or null when this version doesn't have it. */
export function backgroundPicture(
  id: number | null | undefined,
): ImageSourcePropType | null {
  return id ? PICTURES[id] ?? null : null;
}
