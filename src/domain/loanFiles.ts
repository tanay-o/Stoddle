// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The files that go with a lent book (1.2, F24, F27), each way: the copy's sides, what the lender
 * chose from inside it, and the pages a borrower sends back. Each is written down before it is sent
 * and has one name through every retry, so a file sent twice is kept once. The phone that gets them
 * says in its loan signals which it has saved (`have`): the SDK confirms a file before the app has it.
 * Everything read here was sent by another phone, so it is checked.
 */
import { PAGE_KINDS, LONGEST_TEXT, readMarks, readStuck } from './bookPages';
import type { OwnPage } from './bookPages';
import { isCopyCondition } from './bookCopy';
import type { CopyCondition } from './bookCopy';
import { readDrawing } from './drawing';
import { leftThings, readExtras } from './loans';
import type { Loan, LoanExtras } from './loans';

export { MOST_PAGES } from './loans';

export const LOAN_FILE_KINDS = [
  'front',
  'spine',
  'back',
  'inside',
  'earlier',
  'page',
  'left',
] as const;
export type LoanFileKind = (typeof LOAN_FILE_KINDS)[number];

/** The most files one loan can bring to a phone. */
export const MOST_FILES = 32;
/** The largest file kept, in base64 letters: about 3 MB, more than a page's photo with a drawing. */
export const MOST_LETTERS = 4_000_000;

export interface LoanFile {
  loanId: string;
  /** What it is called on both phones. */
  name: string;
  /** From this phone, or to it. */
  way: 'out' | 'in';
  kind: LoanFileKind;
  /** What it is called on the lender's list; files with one label are one line there. */
  label: string;
  /** The place in which it goes: the cover first. */
  place: number;
  /** A picture's `data:` URI, or JSON. Empty once the other phone has it, or when it was broken. */
  body: string;
  /** Out: the other phone has saved it. In: always, but for a page that waits for a yes. */
  done: boolean;
}

const SIDE_FILES = {
  front: 'jpg',
  spine: 'spine.jpg',
  back: 'back.jpg',
} as const;

/** The front keeps the name Stoddle 1.1 knows. */
export function fileNameOf(
  loanId: string,
  kind: LoanFileKind,
  pageId = '',
): string {
  if (kind === 'page' || kind === 'left')
    return `${loanId}.${kind}.${pageId}.json`;
  return kind === 'inside' || kind === 'earlier'
    ? `${loanId}.${kind}.json`
    : `${loanId}.${SIDE_FILES[kind]}`;
}

export function readFileName(
  name: string,
): { loanId: string; kind: LoanFileKind; pageId: string } | null {
  if (name.length > 160) return null;
  const parts =
    /^([\w-]+)\.(?:(?:(spine|back)\.)?jpg|(inside|earlier)\.json|(page|left)\.([\w-]+)\.json)$/.exec(
      name,
    );
  if (!parts) return null;
  const [, loanId, side, inside, page, pageId = ''] = parts;
  return {
    loanId,
    kind: (side ?? inside ?? page ?? 'front') as LoanFileKind,
    pageId,
  };
}

/** What the lender chose from inside their copy. Where it came from is never part of it. */
export interface LentInside {
  condition: CopyCondition | null;
  quotes: NonNullable<LoanExtras['quotes']>;
  words: NonNullable<LoanExtras['words']>;
}

/** What one earlier reader let later ones see; no name unless they allowed that too. */
export interface EarlierReader {
  name: string | null;
  extras: LoanExtras;
}

/** The lent book as the borrower sees it. */
export interface LentCopy extends LentInside {
  front: string | null;
  spine: string | null;
  back: string | null;
  earlier: EarlierReader[];
  pages: LentPage[];
}

/** A page on its way with a loan. */
export type LentPage = Pick<
  OwnPage,
  'id' | 'page' | 'kind' | 'text' | 'marks' | 'stuck' | 'drawing' | 'photo'
> & {
  /** It isn't the sender's own: an earlier reader added it. */
  earlier: { name: string | null } | null;
};

export function lentPage(
  page: OwnPage,
  earlier: LentPage['earlier'] = null,
): LentPage {
  const { id, kind, text, marks, stuck, drawing, photo } = page;
  return {
    id,
    page: page.page,
    kind,
    text,
    marks,
    stuck,
    drawing,
    photo,
    earlier,
  };
}

type Obj = Record<string, unknown>;
const read = (body: string): Obj | null => {
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Obj)
      : null;
  } catch {
    return null;
  }
};
const nameOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : null;

export function readInside(body: string): LentInside | null {
  const value = read(body);
  if (!value) return null;
  const { quotes, words } =
    readExtras({ quotes: value.quotes, words: value.words }) ?? {};
  return {
    condition: isCopyCondition(value.condition) ? value.condition : null,
    quotes: quotes ?? [],
    words: words ?? [],
  };
}

export function readEarlier(body: string): EarlierReader[] {
  const readers = read(body)?.readers;
  if (!Array.isArray(readers)) return [];
  return readers.slice(0, MOST_FILES).flatMap(one => {
    const { name, extras } = (one ?? {}) as Obj;
    const left = readExtras(extras);
    return left ? [{ name: nameOf(name), extras: left }] : [];
  });
}

const PHOTO = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;

export function readLentPage(body: string): LentPage | null {
  const value = read(body);
  if (!value) return null;
  const { id, page, kind, photo, earlier } = value;
  const known = PAGE_KINDS.find(k => k === kind);
  if (!known || typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id))
    return null;
  if (!Number.isInteger(page) || Number(page) < 1) return null;
  const picture = typeof photo === 'string' && PHOTO.test(photo) ? photo : null;
  if (known === 'photo' && !picture) return null;
  const text =
    known === 'photo' || typeof value.text !== 'string'
      ? ''
      : value.text.slice(0, LONGEST_TEXT);
  return {
    id,
    page: Number(page),
    kind: known,
    text,
    marks: readMarks(value.marks, text),
    stuck: readStuck(value.stuck).slice(0, 100),
    drawing: readDrawing(value.drawing),
    photo: known === 'photo' ? picture : null,
    earlier:
      typeof earlier === 'object' && earlier !== null
        ? { name: nameOf((earlier as Obj).name) }
        : null,
  };
}

/** Hermes and Node both have these; React Native's types leave them out. */
const { btoa, atob } = globalThis as unknown as {
  btoa(bytes: string): string;
  atob(base64: string): string;
};
const IMAGE = /^data:image\/(jpeg|png);base64,/;
/** Every letter past ASCII is written as its number, so the text is bytes as it is. */
const plain = (json: string) =>
  json.replace(
    /[\u0080-\uffff]/g,
    letter => `\\u${letter.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

/** A file's bytes, as base64. */
export const toBytes = (body: string): string =>
  IMAGE.test(body) ? body.replace(IMAGE, '') : btoa(plain(body));

/** What arrived as it is kept; empty when it can't be read, so it isn't asked for again. */
export function fromBytes(kind: LoanFileKind, base64: string): string {
  if (base64.length > MOST_LETTERS) return '';
  if (kind === 'front' || kind === 'spine' || kind === 'back')
    return `data:image/jpeg;base64,${base64}`;
  let body: string;
  try {
    body = atob(base64);
  } catch {
    return '';
  }
  const good =
    kind === 'page' || kind === 'left' ? readLentPage(body) : read(body);
  return good ? body : '';
}

/** Whether this side takes a file of this kind for this loan now. */
export function takesFile(loan: Loan, kind: LoanFileKind): boolean {
  if (loan.restored) return false;
  if (loan.role === 'borrower')
    return (
      kind !== 'left' &&
      (loan.state === 'active' || loan.state === 'giving_back')
    );
  // Pages may still be on their way once the lender has the book.
  return (
    kind === 'left' &&
    (loan.state === 'active' ||
      loan.state === 'giving_back' ||
      loan.state === 'returned')
  );
}

/** Whether this side's own files go out for this loan now. */
export function sendsFiles(loan: Loan): boolean {
  if (loan.restored || !loan.peerFiles) return false;
  return loan.role === 'lender'
    ? loan.state === 'active' || loan.state === 'giving_back'
    : loan.state === 'giving_back' || loan.state === 'returned';
}

/** How long after the book is back a page may still be said to be on its way. */
const LATE_PAGES_MS = 30 * 86_400_000;

/**
 * The borrower's pages going back with the book, while some are still on their way: how many the
 * owner's phone has, of how many. Null once all are there, or when none were sent.
 */
export function pagesOnTheWay(
  loan: Loan,
  files: readonly Pick<LoanFile, 'kind' | 'way' | 'done'>[],
  now: number,
): { there: number; all: number } | null {
  if (loan.restored) return null;
  if (loan.state !== 'giving_back' && loan.state !== 'returned') return null;
  if (loan.closedAt !== null && now - loan.closedAt > LATE_PAGES_MS)
    return null;
  const left = files.filter(f => f.kind === 'left');
  const all = loan.role === 'lender' ? loan.pagesBack ?? 0 : left.length;
  const there = left.filter(f => f.way === 'in' || f.done).length;
  return there < all ? { there, all } : null;
}

/** A page that came back, as one of the owner's book in the borrower's name. Null when broken. */
export function pageCameBack(
  loan: Pick<Loan, 'id' | 'bookId' | 'peer'>,
  { name, body }: Pick<LoanFile, 'name' | 'body'>,
  now: number,
): OwnPage | null {
  const file = readFileName(name);
  const left = file && readLentPage(body);
  if (!left) return null;
  const { page, kind, text, marks, stuck, drawing, photo } = left;
  return {
    page,
    kind,
    text,
    marks,
    stuck,
    drawing,
    photo,
    // Never the sender's own id: it could be that of a page already here.
    id: `${loan.id}-${file.pageId}`,
    bookId: loan.bookId,
    leftBy: { name: loan.peer.name, loanId: loan.id },
    createdAt: now,
    updatedAt: now,
  };
}

/** Pages that came back and wait for the owner's yes. */
export const waitingPages = <T extends Pick<LoanFile, 'kind' | 'way' | 'done'>>(
  files: readonly T[],
): T[] => files.filter(f => f.way === 'in' && f.kind === 'left' && !f.done);

/** How many things that came back with a book wait for the owner's yes, once it is back. */
export const waitingFor = (
  loan: Loan,
  files: readonly Pick<LoanFile, 'kind' | 'way' | 'done'>[],
): number =>
  loan.role === 'lender' && loan.state === 'returned'
    ? (loan.extras?.ask ? leftThings(loan.extras).length : 0) +
      waitingPages(files).length
    : 0;

export interface SentLine {
  label: string;
  /** How much of it the other phone has, 0 to 100. */
  percentage: number;
  state: 'there' | 'going' | 'waiting';
}

/** The lender's list of what goes with the book, one line for each label. */
export function sentLines(
  files: readonly Pick<LoanFile, 'name' | 'label' | 'done' | 'way'>[],
  going: { name: string; percentage: number } | undefined,
): SentLine[] {
  const labels = new Map<string, { all: number; done: number; now: number }>();
  for (const { way, label, done, name } of files) {
    if (way !== 'out') continue;
    const line = labels.get(label) ?? { all: 0, done: 0, now: -1 };
    line.all += 1;
    if (done) line.done += 1;
    else if (going?.name === name) line.now = going.percentage;
    labels.set(label, line);
  }
  return [...labels].map(([label, { all, done, now }]) => ({
    label,
    percentage: Math.round((done * 100 + Math.max(0, now)) / all),
    state: done === all ? 'there' : now >= 0 || done > 0 ? 'going' : 'waiting',
  }));
}
