// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is inside your copy (1.2, F27), page by page: where it came from, then the pages the reader
 * added (F24) and what the friends who borrowed it left, in the order of the book's own pages, what has no page after that, and an empty
 * page for the next reader. Only what is already on this phone: nothing is sent.
 */
import { CONDITION_NAMES } from './bookCopy';
import type { BookCopy } from './bookCopy';
import type { OwnPage } from './bookPages';
import { pickKey } from './bookPicks';
import type { BookPick, Pickable } from './bookPicks';
import type { LentCopy } from './loanFiles';
import { placeName } from './pagePlace';
import { leftKey } from './loans';
import type { LoanExtras } from './loans';

export interface CopyPage {
  key: string;
  kind:
    | 'from'
    | 'quote'
    | 'word'
    | 'review'
    | 'note'
    | 'own'
    | 'pick'
    | 'empty';
  /** Under the book: whose page it is, and which. */
  who: string;
  sub: string;
  /** At the top of the page, such as "Jonah kept this". */
  heading: string | null;
  text: string;
  /** The word itself, with its meaning as the text. */
  word: string | null;
  /** The book's page it was left on. */
  page: number | null;
  condition: string | null;
  /** The reader's own page, which can be edited. */
  own?: OwnPage;
  /** One of the reader's own quotes or words, which can be taken out of the book. */
  pick?: Pick<BookPick, 'kind' | 'ref'>;
  /** Someone else's page: it can be read, not changed. */
  locked?: true;
  /** Something a friend left, which the owner can take out of the book (`leftKey`). */
  left?: { loanId: string; key: string };
  /** The page's words for a screen reader. */
  spoken: string;
}

/** What one friend left when they gave the book back. */
export interface ReaderLeft {
  name: string;
  /** Given for the owner's own book, where each thing can be taken out. */
  loanId?: string;
  extras: LoanExtras;
}

/** How much one page holds. A wide letter, such as a Chinese one, counts as two. */
const PAGE_HOLDS = 220;
const FIRST_WIDE = 0x2e80;

/** The text in page-sized parts, cut between words; only a word longer than a page is cut. */
function pageParts(text: string): string[] {
  const parts: string[] = [];
  let part = '';
  let held = 0;
  let space = -1;
  for (const letter of text.trim()) {
    const size = (letter.codePointAt(0) ?? 0) >= FIRST_WIDE ? 2 : 1;
    if (held + size > PAGE_HOLDS) {
      const rest = space > 0 ? part.slice(space + 1) : '';
      parts.push(space > 0 ? part.slice(0, space) : part);
      part = rest;
      held = [...rest].reduce(
        (sum, l) => sum + ((l.codePointAt(0) ?? 0) >= FIRST_WIDE ? 2 : 1),
        0,
      );
      space = -1;
    }
    if (/\s/.test(letter)) space = part.length;
    part += letter;
    held += size;
  }
  if (part.trim() !== '' || parts.length === 0) parts.push(part);
  return parts;
}

type Draft = Omit<CopyPage, 'key' | 'who' | 'condition'>;

function leftBy({ name, extras, loanId }: ReaderLeft): Draft[] {
  const reader = name || 'A friend';
  const drafts: Draft[] = [];
  // It waits for the owner's yes (1.2).
  if (extras.ask) return drafts;
  const out = new Set(extras.out ?? []);
  const add = (
    /** Its `leftKey`. */
    key: string,
    draft: Pick<Draft, 'kind' | 'heading' | 'text' | 'page'> & {
      word?: string;
      /** What it is, for a screen reader, and its line when it has no page. */
      as: string;
      loose: string;
    },
  ) => {
    if (out.has(key)) return;
    const { as, loose, word = null, ...page } = draft;
    const parts = pageParts(page.text);
    parts.forEach((text, i) => {
      const where = page.page === null ? loose : `Page ${page.page}`;
      drafts.push({
        ...page,
        text,
        word,
        sub:
          parts.length > 1
            ? `${where}, part ${i + 1} of ${parts.length}`
            : where,
        spoken: `${as}${word ? `${word}. ` : ''}${text}`.trim(),
        ...(loanId ? { left: { loanId, key } } : {}),
      });
    });
  };
  (extras.quotes ?? []).forEach((quote, i) =>
    add(leftKey('quote', i), {
      kind: 'quote',
      heading: `${reader} kept this`,
      text: quote.text,
      page: quote.page,
      as: 'A quote: ',
      loose: 'A quote, no page',
    }),
  );
  (extras.words ?? []).forEach((word, i) =>
    add(leftKey('word', i), {
      kind: 'word',
      heading: `${reader} looked this up`,
      text: word.meaning ?? '',
      word: word.word,
      page: word.page,
      as: 'A word: ',
      loose: 'A word, no page',
    }),
  );
  const stars = extras.rating == null ? null : `${extras.rating} of 5`;
  if (extras.review || stars)
    add(leftKey('review'), {
      kind: 'review',
      heading: extras.review
        ? `${reader} wrote${stars ? ` · ${stars}` : ''}`
        : `${reader}'s rating`,
      text: extras.review || stars || '',
      page: null,
      as: extras.review && stars ? `${stars}. ` : '',
      loose: 'About the book',
    });
  (extras.notes ?? []).forEach((note, i) =>
    add(leftKey('note', i), {
      kind: 'note',
      heading: `${reader} wrote`,
      text: note,
      page: null,
      as: 'A note: ',
      loose: 'A note, no page',
    }),
  );
  return drafts;
}

/** What a screen reader says is on it: its words, then what is stuck on. */
function ownSpoken({ kind, text, stuck, drawing }: OwnPage): string {
  const words =
    kind === 'photo'
      ? 'A photo of the page'
      : text.trim() || (drawing.length > 0 ? 'A drawing' : 'Nothing on it');
  const drawn =
    drawing.length > 0 && (kind === 'photo' || text.trim()) ? 'Drawn on' : '';
  const things =
    stuck.length === 1
      ? 'One thing stuck on'
      : stuck.length > 1
      ? `${stuck.length} things stuck on`
      : '';
  return [words, drawn, things].filter(Boolean).join('. ');
}

/** A page the reader added, or one a friend left in their book. */
export const ownPage = (own: OwnPage): CopyPage => ({
  key: `own ${own.id}`,
  kind: 'own',
  who: own.leftBy
    ? `From ${own.leftBy.name || 'a friend'}`
    : own.kind === 'photo'
    ? 'Your photo of a page'
    : own.kind === 'printed'
    ? 'A page you scanned'
    : 'Your page',
  ...(own.leftBy ? { locked: true } : {}),
  sub: own.draft ? 'Only on this phone' : placeName(own.page),
  heading: null,
  text: own.text,
  word: null,
  page: own.page,
  condition: null,
  own,
  spoken: ownSpoken(own),
});

function pickedPages(one: Pickable): Unkeyed[] {
  const { kind, ref, text, meaning, page } = one;
  const word = kind === 'word';
  const where = page === null ? 'No page' : `Page ${page}`;
  const parts = pageParts(word ? meaning ?? '' : text);
  return parts.map((part, i) => ({
    key: `${pickKey(one)}${i > 0 ? ` ${i}` : ''}`,
    kind: word ? 'word' : 'quote',
    who: word ? 'A word you picked' : 'A quote you picked',
    sub:
      parts.length > 1 ? `${where}, part ${i + 1} of ${parts.length}` : where,
    heading: word ? 'You looked this up' : 'You kept this',
    text: part,
    word: word ? text : null,
    page,
    condition: null,
    pick: { kind, ref },
    spoken: word ? `${text}. ${part}`.trim() : part,
  }));
}

/** The reader's own pages come with a key, and so do their quotes and words. */
type Unkeyed = Omit<CopyPage, 'key'> & { key?: string };

export function copyPages(
  copy: Pick<BookCopy, 'cameFrom' | 'condition'> | null,
  readers: readonly ReaderLeft[],
  mine: readonly OwnPage[] = [],
  picked: readonly Pickable[] = [],
): CopyPage[] {
  const condition = copy?.condition ? CONDITION_NAMES[copy.condition] : null;
  const story = pageParts(copy?.cameFrom ?? '');
  const own = story.map(
    (text, i): Omit<CopyPage, 'key'> => ({
      kind: 'from',
      who: 'Where it came from',
      sub:
        story.length > 1
          ? `Only you see this page, part ${i + 1} of ${story.length}`
          : 'Only you see this page',
      heading: null,
      text,
      word: null,
      page: null,
      condition: i === story.length - 1 ? condition : null,
      spoken:
        [
          text,
          i === story.length - 1 && condition ? `Condition: ${condition}` : '',
        ]
          .filter(Boolean)
          .join('. ') || 'Nothing noted yet',
    }),
  );
  const left = readers.flatMap(reader =>
    leftPages(reader, `Left by ${reader.name || 'a friend'}`),
  );
  const chosen = picked.flatMap(pickedPages);
  return bound(own, [...mine.map(ownPage), ...chosen, ...left]);
}

const leftPages = (reader: ReaderLeft, who: string): Unkeyed[] =>
  leftBy(reader).map(draft => ({ ...draft, who, condition: null }));

/**
 * A lent book on the borrower's phone (1.2): what its owner sent and what earlier readers let others
 * see, which can only be read, and the pages the borrower adds.
 */
export function lentPages(
  owner: string,
  lent: Pick<LentCopy, 'quotes' | 'words' | 'earlier' | 'pages'>,
  mine: readonly OwnPage[],
): CopyPage[] {
  const theirs = lent.pages.map(({ earlier, ...page }): Unkeyed => {
    const own: OwnPage = {
      ...page,
      id: `lent ${page.id}`,
      bookId: '',
      createdAt: 0,
      updatedAt: 0,
    };
    return {
      ...ownPage(own),
      who: earlier
        ? `From ${earlier.name ?? 'an earlier reader'}`
        : own.kind === 'photo'
        ? `${owner}'s photo of a page`
        : own.kind === 'printed'
        ? `A page ${owner} scanned`
        : `${owner}'s page`,
      locked: true,
    };
  });
  return bound(
    [],
    [
      ...mine.map(ownPage),
      ...theirs,
      ...leftPages(
        { name: owner, extras: { quotes: lent.quotes, words: lent.words } },
        `From ${owner}`,
      ),
      ...lent.earlier.flatMap(({ name, extras }) =>
        leftPages(
          { name: name ?? 'An earlier reader', extras },
          `From ${name ?? 'an earlier reader'}`,
        ),
      ),
    ],
  );
}

/** The pages in the book's order, what has no page after them, and an empty one last. */
function bound(
  first: readonly Unkeyed[],
  rest: readonly Unkeyed[],
): CopyPage[] {
  // Sorting keeps what is on one page in the order it was left.
  const placed = rest
    .filter(({ page }) => page !== null)
    .sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
  const loose = rest.filter(({ page }) => page === null);
  const last = 'What the next reader leaves goes here.';
  const empty: Omit<CopyPage, 'key'> = {
    kind: 'empty',
    who: 'An empty page',
    sub: 'For the next reader',
    heading: null,
    text: last,
    word: null,
    page: null,
    condition: null,
    spoken: last,
  };
  // The reader's own pages keep their key, and so their paper, wherever they are. The rest are
  // counted without them, so a page added among them changes none of theirs.
  let n = 0;
  const all: Unkeyed[] = [...first, ...placed, ...loose, empty];
  return all.map(page => ({
    ...page,
    key: page.key ?? `${n++} ${page.kind}`,
  }));
}
