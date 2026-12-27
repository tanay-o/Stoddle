// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's pages and their order (1.2), for each kind of reader: a new one, one whose profile came
 * back from a Stoddle export, and one who has Stoddle already and keeps their profile or makes
 * another. Pure.
 */
import type { InternetChoice } from './look';

export type SetupPage =
  | 'name'
  | 'look'
  | 'theme'
  | 'genres'
  | 'style'
  | 'languages'
  | 'interests'
  | 'internet'
  | 'nearby'
  | 'share'
  | 'book'
  | 'picks'
  | 'closing';

/** `restored`: the profile came from an export. `keep` and `new`: setup taken again. */
export type SetupWay = 'first' | 'restored' | 'keep' | 'new';

/** The pages with a round icon of their own, in order. */
export const SETUP_STEPS = [
  'name',
  'look',
  'genres',
  'internet',
  'nearby',
  'book',
] as const satisfies readonly SetupPage[];

export interface SetupFacts {
  way: SetupWay;
  internet: InternetChoice;
  online: boolean;
  /** A file brought books in, so the shelf isn't empty and the picks aren't offered. */
  broughtBooks: boolean;
  /** The Stoddle picks can be offered: this build has them and they aren't on the shelf. */
  picksOffered: boolean;
}

/**
 * The pages this reader sees. The picks are offered only when no file brought books in and their
 * covers can come: no pick is
 * ever shown before its own cover is on the phone.
 */
export function setupPages(facts: SetupFacts): SetupPage[] {
  const { way, broughtBooks, internet, online, picksOffered } = facts;
  const pages: SetupPage[] =
    way === 'restored'
      ? ['theme']
      : ['name', 'look', 'theme', 'genres', 'style', 'languages', 'interests'];
  pages.push('internet', 'nearby', 'share', 'book');
  if (picksOffered && !broughtBooks && online && internet !== 'never')
    pages.push('picks');
  pages.push('closing');
  return pages;
}

/** The page after this one; closing when it is the last, or was left out meanwhile. */
export function pageAfter(
  page: SetupPage,
  pages: readonly SetupPage[],
): SetupPage {
  const at = pages.indexOf(page);
  return (at === -1 ? undefined : pages[at + 1]) ?? 'closing';
}

/** The pages without an icon of their own, and whose they share. */
const SHARED: Partial<Record<SetupPage, SetupPage>> = {
  theme: 'look',
  style: 'genres',
  languages: 'genres',
  interests: 'genres',
  share: 'nearby',
  picks: 'book',
};

/** Which round icon is lit on a page. */
export function stepOf(page: SetupPage): number {
  const step = SHARED[page] ?? page;
  return (SETUP_STEPS as readonly SetupPage[]).indexOf(step);
}

export type ClosingKind =
  /** The two rows of covers over the waves, until each cover has been looked for. */
  | 'covers'
  /** Nothing to wait for: the reader's own card. */
  | 'card';

/** What the last page shows. With covers off or no signal there is nothing to wait for. */
export function closingKind(facts: {
  coversMissing: number;
  internet: InternetChoice;
  online: boolean;
}): ClosingKind {
  return facts.coversMissing > 0 && facts.online && facts.internet !== 'never'
    ? 'covers'
    : 'card';
}
