// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a page of your copy goes (1.2; the user's design, 2026-12-27): at the front, on one of the
 * book's pages, or at the back. It is kept as the page's number, in the order of the book: the front
 * is before page 1 and the back after any last page, so everything that sorts by page is right, and
 * a database, a lent page and an export need nothing new.
 */
export const FRONT_PAGE = 0;
export const BACK_PAGE = 1_000_000;

export type PagePlace = 'front' | 'page' | 'back';

export const placeOf = (page: number): PagePlace =>
  page <= FRONT_PAGE ? 'front' : page >= BACK_PAGE ? 'back' : 'page';

/** The number printed on the page; null at the front and the back, which have none. */
export const numberOn = (page: number): number | null =>
  placeOf(page) === 'page' ? page : null;

/** The same for a page that may still be a draft: its place isn't chosen yet. */
export const printedOn = (page: {
  page: number;
  draft?: true;
}): number | null => (page.draft ? null : numberOn(page.page));

const NAMES = { front: 'At the front', back: 'At the back' } as const;

/** Where it is, in words: "Page 58", "At the front". */
export function placeName(page: number): string {
  const place = placeOf(page);
  return place === 'page' ? `Page ${page}` : NAMES[place];
}

/** Whether a page kept or sent by a phone has a place. */
export const hasPlace = (page: unknown): page is number =>
  Number.isInteger(page) &&
  Number(page) >= FRONT_PAGE &&
  Number(page) <= BACK_PAGE;

/** Where a new page waits until its place is chosen: on the page being read, or at the front. */
export const firstPlace = (readAt: number, totalPages: number): number =>
  readAt <= 0
    ? FRONT_PAGE
    : totalPages > 0
    ? Math.min(readAt, totalPages)
    : readAt;

/** The numbers to pick from. A book whose length isn't known has plenty, and `now` at least. */
export function pageNumbers(totalPages: number, now: number): number[] {
  const last = totalPages > 0 ? totalPages : Math.max(2000, now + 200);
  return Array.from({ length: last }, (_, i) => i + 1);
}
