// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The page inside a Stoddle pick (1.2): its line, and what is stuck round it. Everything a reader can
 * stick on a page is used, at places that look random but come from the book's title, so a book looks
 * the same on every phone and every day. Nothing lies over the words or over something else. None of it
 * is saved: it isn't the reader's own page, quote or tab.
 */
import { LEAF, seeded } from './book3d';
import type { OwnPage } from './bookPages';
import { bookTabs } from './bookTabs';
import type { BookTab } from './bookTabs';
import type { CopyPage } from './copyPages';
import { inQuotes } from './quotes';
import type { QuotedPick } from './quotedPicks';
import { NOTE_SHAPE_IDS, STATIONERY_COLOURS } from './stationery';
import type { StationeryKind } from './stationery';
import { STUCK_SIZE, lies, movedTo } from './stuck';
import type { Side, Stuck } from './stuck';

/** Where the line is printed: the largest of `sizes` that keeps it within `tall`. */
export const PICK_WORDS = {
  x: 22,
  top: 46,
  wide: 132,
  tall: 124,
  sizes: [19, 17.5, 16, 14.5, 13.5, 12.5],
  line: 1.3,
  /** Under it, where in the book it is. */
  where: 26,
} as const;

/** How far apart two things stuck on are kept. */
const APART = 5;
/** Places tried for one thing, and whole arrangements for a book. */
const TRIES = 60;
const ATTEMPTS = 200;
const SIDES: readonly Side[] = ['right', 'top', 'bottom'];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The part of the page a thing covers, with what is past the edge. */
export function stuckBox(stuck: Stuck): Box {
  const { width, height } = STUCK_SIZE[stuck.item.kind];
  const { x, y, roll } = lies(stuck);
  const [w, h] = roll % 180 === 0 ? [width, height] : [height, width];
  return { x: x - w / 2, y: y - h / 2, w, h };
}

const touches = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.w + gap &&
  b.x < a.x + a.w + gap &&
  a.y < b.y + b.h + gap &&
  b.y < a.y + a.h + gap;

/** The words keep all the room they may need, whatever size they end up. */
export const WORDS_BOX: Box = {
  x: PICK_WORDS.x - 4,
  y: PICK_WORDS.top - 4,
  w: PICK_WORDS.wide + 8,
  h: PICK_WORDS.tall + PICK_WORDS.where + 4,
};

/** One way to scatter things over the page, or null when they don't all fit or a side has none. */
function scatter(title: string, attempt: number): Stuck[] | null {
  const random = seeded(`${title} stuck ${attempt}`);
  const any = <T>(from: readonly T[]): T =>
    from[Math.floor(random() * from.length)];
  const take = <T>(from: T[]): T =>
    from.splice(Math.floor(random() * from.length), 1)[0];
  const colours = STATIONERY_COLOURS.map(({ id }) => id);
  const shapes = [...NOTE_SHAPE_IDS];
  const kinds: StationeryKind[] = ['tab', 'note', 'strip', 'tab'];
  if (random() < 0.7) kinds.push('tab');
  if (random() < 0.6) kinds.push('note');
  if (random() < 0.35) kinds.push('strip');

  const placed: Stuck[] = [];
  const boxes: Box[] = [WORDS_BOX];
  // Each side has its turn before one comes again.
  let turns: Side[] = [];
  const all = kinds.every((kind, i) => {
    if (turns.length === 0) turns = [...SIDES];
    const first = take(turns);
    const colour = take(colours);
    const id = `${title} ${i}`;
    const shape = kind === 'note' ? take(shapes) : null;
    for (let n = 0; n < TRIES; n++) {
      const side = n < TRIES / 3 ? first : any(SIDES);
      const at = random();
      const far = 999;
      const stuck: Stuck =
        shape !== null
          ? movedTo(
              { id, item: { kind: 'note', colour, shape }, x: 0, y: 0 },
              side === 'right' ? far : at * LEAF.width,
              side === 'right' ? at * LEAF.height : side === 'top' ? -far : far,
            )
          : { id, item: { kind: kind as 'tab' | 'strip', colour }, side, at };
      const box = stuckBox(stuck);
      if (boxes.some(other => touches(box, other, APART))) continue;
      placed.push(stuck);
      boxes.push(box);
      return true;
    }
    return false;
  });
  const out = boxes.slice(1);
  const everySide =
    out.some(({ x, w }) => x + w > LEAF.width) &&
    out.some(({ y }) => y < 0) &&
    out.some(({ y, h }) => y + h > LEAF.height);
  return all && everySide ? placed : null;
}

/** The first way that works: the same for a title every time. */
function scattered(title: string): Stuck[] {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const found = scatter(title, attempt);
    if (found) return found;
  }
  return [];
}

const pages = new Map<string, OwnPage>();

/** The page as the book's own pages are kept, so what is on it is drawn as theirs is. */
function pageOf(pick: QuotedPick): OwnPage {
  let page = pages.get(pick.title);
  if (!page) {
    page = {
      id: `pick ${pick.title}`,
      bookId: '',
      page: Math.max(1, Math.round(pick.at * pick.totalPages)),
      kind: 'printed',
      text: inQuotes(pick.quote),
      marks: [],
      stuck: scattered(pick.title),
      drawing: [],
      photo: null,
      createdAt: 0,
      updatedAt: 0,
    };
    pages.set(pick.title, page);
  }
  return page;
}

/** The one page a pick opens to. */
export function pickPage(pick: QuotedPick): CopyPage {
  const own = pageOf(pick);
  return {
    key: own.id,
    kind: 'pick',
    who: pick.author,
    sub: pick.where,
    heading: null,
    text: own.text,
    word: null,
    page: null,
    condition: null,
    own,
    locked: true,
    spoken: `${own.text} ${pick.where}`,
  };
}

const stickingOut = new Map<string, readonly BookTab[]>();

/** What sticks out of the closed book. */
export function pickTabs(pick: QuotedPick): readonly BookTab[] {
  let tabs = stickingOut.get(pick.title);
  if (!tabs) {
    tabs = bookTabs([pageOf(pick)], pick.totalPages);
    stickingOut.set(pick.title, tabs);
  }
  return tabs;
}
