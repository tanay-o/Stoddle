// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How large a book's cover is in each place (2026-12-31): its real size on shelves and pages, and
 * whole inside the usual room in lists and menus.
 */
import { coverShape, fitBox, realBox } from '../domain/bookBox';
import type { Box } from '../domain/bookBox';
import type { PrintedSize } from '../domain/editionFacts';
import { pictureShape } from '../domain/pictureShape';
import { coverSizes, largeWidest } from './theme';

export type CoverSize = keyof typeof coverSizes;

/** In lists a cover keeps the usual room, so the words beside it stay in line. */
const IN_LISTS: readonly CoverSize[] = ['pick', 'row', 'list'];
export const keepsRoom = (size: CoverSize) => IN_LISTS.includes(size);

export function coverBox(
  size: CoverSize,
  image: string | null | undefined,
  printed?: PrintedSize | null,
  /** Whole inside the usual room here too. */
  fits = keepsRoom(size) || size === 'menu',
): Box {
  const usual = coverSizes[size];
  const shape = coverShape(printed, pictureShape(image));
  if (fits) return fitBox(usual, shape);
  return realBox(usual, shape, size === 'large' ? largeWidest : undefined);
}
