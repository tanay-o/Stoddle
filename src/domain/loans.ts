// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lending (2026-12-02): a reader lends a scanned, owned book to a friend. Both phones keep the
 * loan; they agree through small signals sent as direct messages, like friend signals. Each field
 * has one writer (the lender owns the offer, Return by and the return; the borrower owns the
 * answer, progress and Give back), and each side resends its latest snapshot when the two meet.
 */
import { inQuotes } from './quotes';
import { readSize } from './editionFacts';
import type { PrintedSize } from './editionFacts';
import type { CardFields } from './friends';
import { isBookStatus } from './library';
import type { BookStatus, LibraryBook } from './library';
import { readComing, readMoved } from './loanTransfer';
import type { Coming } from './loanTransfer';
import { localDate, localTime } from './week';

/** The most pages that go with one loan, each way. */
export const MOST_PAGES = 20;

export const DAY_MS = 86_400_000;
export const LENDER_REMINDER_DAYS = 3;
export const BORROWER_REMINDER_DAYS = 7;
const MAX_TEXT = 2000;
const MAX_ITEMS = 50;

export type LoanRole = 'lender' | 'borrower';
export type LoanState =
  | 'offered'
  | 'active'
  | 'giving_back'
  | 'returned'
  | 'declined'
  | 'withdrawn';
export const OPEN_STATES: readonly LoanState[] = [
  'offered',
  'active',
  'giving_back',
];
export const isOpen = (loan: Loan): boolean => OPEN_STATES.includes(loan.state);

/** Who the loan is with, kept on the loan so it outlives the friendship. No address once restored. */
export interface LoanPeer {
  address: string | null;
  name: string;
  emoji: string;
  colour: string;
}

/** The exact copy lent: the scanned edition. */
export interface LoanEdition {
  isbn: string;
  title: string;
  author: string;
  totalPages: number;
  published: string | null;
  publisher: string | null;
  coverId: number | null;
  /** How large the printed book is, where the lender's phone knew it (2026-12-31). */
  size?: PrintedSize;
}

export interface LoanProgress {
  page: number;
  totalPages: number;
  status: BookStatus;
  lastReadAt: number | null;
}

export interface LoanQuote {
  text: string;
  page: number | null;
}
export interface LoanWord {
  word: string;
  meaning: string | null;
  page: number | null;
}

/** What the borrower chose to send with the book on Give back. */
export interface LoanExtras {
  rating?: number;
  review?: string;
  quotes?: LoanQuote[];
  notes?: string[];
  words?: LoanWord[];
  /** Which of these the owner took out of the book, by `leftKey` (1.2). Never sent. */
  out?: string[];
  /** They wait for the owner's yes, and aren't in the book yet (1.2). Never sent. */
  ask?: true;
}

/** What a borrower lets later readers see of what they left (1.2). Both start off. */
export interface LoanPass {
  later: boolean;
  name: boolean;
}

export interface Loan {
  id: string;
  bookId: string;
  role: LoanRole;
  peer: LoanPeer;
  profileId: string;
  edition: LoanEdition;
  state: LoanState;
  returnBy: number | null;
  progress: LoanProgress | null;
  progressAt: number | null;
  extras: LoanExtras | null;
  coverFileId: string | null;
  /** The borrower's answer on Give back. */
  pass?: LoanPass;
  /** The other phone has shown that it knows about files (1.2); 1.1 takes only the cover. */
  peerFiles?: boolean;
  /** The borrower keeps the page they're on to themselves (1.2). */
  pageHidden?: boolean;
  /** How many pages the borrower sends back with the book (1.2). */
  pagesBack?: number;
  /** What the other phone said it is sending for this loan (1.2). */
  coming?: Coming;
  /** Restored from an export: history only, never syncs. */
  restored: boolean;
  createdAt: number;
  closedAt: number | null;
}

type Base = {
  rc: 'loan';
  id: string;
  /** The files of this loan this phone has saved (1.2). */
  have?: string[];
  /** What this phone is sending for it (1.2). */
  coming?: Coming;
};
export type LoanSignal =
  | (Base & {
      t: 'offer';
      edition: LoanEdition;
      returnBy: number | null;
      from: CardFields;
    })
  | (Base & {
      t: 'accept';
      /**
       * The borrower no longer shows the page they're on (1.2). A phone on 1.1 drops an accept it
       * has had already, and keeps the last page it was told.
       */
      page?: false;
    })
  | (Base & { t: 'decline' })
  | (Base & { t: 'withdraw' })
  | (Base & { t: 'progress'; progress: LoanProgress })
  | (Base & { t: 'due'; returnBy: number | null })
  | (Base & {
      t: 'giveback';
      extras: LoanExtras;
      pass?: LoanPass;
      /** How many pages come with it (1.2). */
      pages?: number;
    })
  | (Base & { t: 'returned' })
  /**
   * How far this phone's files are (1.2), for the other's bar. Only to a phone that knows files: an
   * older one would take it for a message.
   */
  | (Base & { t: 'moving'; bytes: number });

export function encodeLoanSignal(s: LoanSignal): string {
  return JSON.stringify(s);
}

// Decoding

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const isText = (v: unknown, max = MAX_TEXT): v is string =>
  typeof v === 'string' && v.length <= max;
const numOrNull = (v: unknown): v is number | null => v === null || isNum(v);
const textOrNull = (v: unknown): v is string | null =>
  v === null || isText(v, 200);

function edition(v: unknown): LoanEdition | null {
  if (!isObj(v)) return null;
  const { isbn, title, author, totalPages, published, publisher, coverId } = v;
  if (!isText(isbn, 13) || !isText(title, 500) || !isText(author, 500))
    return null;
  if (!isNum(totalPages) || totalPages < 1) return null;
  if (!textOrNull(published) || !textOrNull(publisher) || !numOrNull(coverId))
    return null;
  // A size that can't be read never stops a loan.
  const size = readSize(v.size);
  return {
    isbn,
    title,
    author,
    totalPages,
    published,
    publisher,
    coverId,
    ...(size ? { size } : {}),
  };
}

function progress(v: unknown): LoanProgress | null {
  if (!isObj(v)) return null;
  const { page, totalPages, status, lastReadAt } = v;
  if (
    !isNum(page) ||
    !isNum(totalPages) ||
    !isBookStatus(status) ||
    !numOrNull(lastReadAt)
  )
    return null;
  return { page, totalPages, status, lastReadAt };
}

function list<T>(v: unknown, item: (x: unknown) => T | null): T[] | null {
  if (!Array.isArray(v) || v.length > MAX_ITEMS) return null;
  const out: T[] = [];
  for (const x of v) {
    const got = item(x);
    if (got === null) return null;
    out.push(got);
  }
  return out;
}

/** What a borrower sent with the book, checked. */
export function readExtras(v: unknown): LoanExtras | null {
  if (!isObj(v)) return null;
  const out: LoanExtras = {};
  if (v.rating !== undefined) {
    if (!isNum(v.rating) || v.rating < 0.5 || v.rating > 5) return null;
    out.rating = v.rating;
  }
  if (v.review !== undefined) {
    if (!isText(v.review)) return null;
    out.review = v.review;
  }
  if (v.quotes !== undefined) {
    const quotes = list(v.quotes, q =>
      isObj(q) && isText(q.text) && numOrNull(q.page)
        ? { text: q.text, page: q.page }
        : null,
    );
    if (!quotes) return null;
    out.quotes = quotes;
  }
  if (v.notes !== undefined) {
    const notes = list(v.notes, n => (isText(n) ? n : null));
    if (!notes) return null;
    out.notes = notes;
  }
  if (v.words !== undefined) {
    const words = list(v.words, w =>
      isObj(w) &&
      isText(w.word, 200) &&
      textOrNull2(w.meaning) &&
      numOrNull(w.page)
        ? { word: w.word, meaning: w.meaning, page: w.page }
        : null,
    );
    if (!words) return null;
    out.words = words;
  }
  return out;
}
const textOrNull2 = (v: unknown): v is string | null => v === null || isText(v);

function cardFields(v: unknown): CardFields | null {
  if (!isObj(v)) return null;
  const out: CardFields = {};
  for (const [k, f] of Object.entries(v)) if (typeof f === 'string') out[k] = f;
  return out;
}

/** File names, or undefined where the other phone doesn't know about files. */
const names = (v: unknown): string[] | undefined =>
  Array.isArray(v)
    ? v.filter((n): n is string => isText(n, 160)).slice(0, 100)
    : undefined;

export const readPass = (v: unknown): LoanPass | undefined =>
  isObj(v) && v.later === true
    ? { later: true, name: v.name === true }
    : undefined;

/** A loan signal, or null for anything else. */
export function decodeLoanSignal(body: string): LoanSignal | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isObj(parsed) || parsed.rc !== 'loan') return null;
  const { id, t } = parsed;
  if (!isText(id, 64) || id === '') return null;
  const have = names(parsed.have);
  const coming = readComing(parsed.coming);
  const base = {
    rc: 'loan' as const,
    id,
    ...(have ? { have } : {}),
    ...(coming ? { coming } : {}),
  };
  switch (t) {
    case 'offer': {
      const e = edition(parsed.edition);
      const from = cardFields(parsed.from);
      if (!e || !from || !numOrNull(parsed.returnBy)) return null;
      return { ...base, t, edition: e, returnBy: parsed.returnBy, from };
    }
    case 'accept':
      return { ...base, t, ...(parsed.page === false ? { page: false } : {}) };
    case 'decline':
    case 'withdraw':
    case 'returned':
      return { ...base, t };
    case 'moving': {
      const bytes = readMoved(parsed.bytes);
      return bytes === null ? null : { ...base, t, bytes };
    }
    case 'progress': {
      const p = progress(parsed.progress);
      return p ? { ...base, t, progress: p } : null;
    }
    case 'due':
      return numOrNull(parsed.returnBy)
        ? { ...base, t, returnBy: parsed.returnBy }
        : null;
    case 'giveback': {
      const x = readExtras(parsed.extras);
      if (!x) return null;
      const pass = readPass(parsed.pass);
      const { pages } = parsed;
      return {
        ...base,
        t,
        extras: x,
        ...(pass ? { pass } : {}),
        ...(isNum(pages) &&
        Number.isInteger(pages) &&
        pages > 0 &&
        pages <= MOST_PAGES
          ? { pages }
          : {}),
      };
    }
    default:
      return null;
  }
}

// State

const close = (loan: Loan, state: LoanState, at: number): Loan => ({
  ...loan,
  state,
  closedAt: at,
});

/**
 * What a received signal makes of this phone's loan; null means ignore it (a repeat, an old
 * signal, or one this side doesn't take). A new borrower loan has an empty `bookId`, `profileId`
 * and peer; the store fills them in.
 */
export function applyLoanSignal(
  loan: Loan | null,
  s: LoanSignal,
  at: number,
): Loan | null {
  if (!loan) {
    if (s.t !== 'offer') return null;
    return {
      id: s.id,
      bookId: '',
      role: 'borrower',
      peer: { address: null, name: '', emoji: '', colour: '' },
      profileId: '',
      edition: s.edition,
      state: 'offered',
      returnBy: s.returnBy,
      progress: null,
      progressAt: null,
      extras: null,
      coverFileId: null,
      restored: false,
      createdAt: at,
      closedAt: null,
    };
  }
  if (!isOpen(loan) || loan.restored) return null;
  if (loan.role === 'borrower') {
    switch (s.t) {
      case 'withdraw':
        // Taken back while this phone's yes was on its way: the lender never had it, so it is over.
        return close(
          loan,
          loan.state === 'offered' ? 'withdrawn' : 'returned',
          at,
        );
      case 'due':
        return loan.returnBy === s.returnBy
          ? null
          : { ...loan, returnBy: s.returnBy };
      case 'returned':
        return loan.state === 'offered' ? null : close(loan, 'returned', at);
      default:
        return null;
    }
  }
  switch (s.t) {
    case 'accept':
      if (loan.state === 'offered') return { ...loan, state: 'active' };
      return s.page === false && loan.state === 'active' && loan.progress
        ? { ...loan, progress: null, progressAt: null }
        : null;
    case 'decline':
      return loan.state === 'offered' ? close(loan, 'declined', at) : null;
    case 'progress': {
      // Progress while still offered means their accept was lost on the way: take it as one.
      if (loan.state === 'offered')
        return {
          ...loan,
          state: 'active',
          progress: s.progress,
          progressAt: at,
        };
      const old = loan.progress?.lastReadAt ?? null;
      const neu = s.progress.lastReadAt;
      if (old !== null && (neu === null || neu < old)) return null;
      if (JSON.stringify(loan.progress) === JSON.stringify(s.progress))
        return null;
      return { ...loan, progress: s.progress, progressAt: at };
    }
    case 'giveback':
      return loan.state === 'active' || loan.state === 'offered'
        ? {
            ...loan,
            state: 'giving_back',
            // Nothing is in the owner's book until they say so.
            extras:
              leftThings(s.extras).length > 0
                ? { ...s.extras, ask: true }
                : s.extras,
            ...(s.pass ? { pass: s.pass } : {}),
            ...(s.pages ? { pagesBack: s.pages } : {}),
          }
        : null;
    default:
      return null;
  }
}

/** What this side resends when it meets the peer, so a missed signal catches up. */
export function snapshotFor(
  loan: Loan,
  from: CardFields = {},
): LoanSignal | null {
  if (loan.restored) return null;
  const base = { rc: 'loan' as const, id: loan.id };
  if (loan.role === 'lender') {
    switch (loan.state) {
      case 'offered':
        return {
          ...base,
          t: 'offer',
          edition: loan.edition,
          returnBy: loan.returnBy,
          from,
        };
      case 'active':
      case 'giving_back':
        return { ...base, t: 'due', returnBy: loan.returnBy };
      case 'returned':
        return { ...base, t: 'returned' };
      case 'withdrawn':
        return { ...base, t: 'withdraw' };
      default:
        return null;
    }
  }
  switch (loan.state) {
    case 'active':
      if (loan.pageHidden) return { ...base, t: 'accept', page: false };
      return loan.progress
        ? { ...base, t: 'progress', progress: loan.progress }
        : { ...base, t: 'accept' };
    case 'giving_back':
      return {
        ...base,
        t: 'giveback',
        extras: loan.extras ?? {},
        ...(loan.pass ? { pass: loan.pass } : {}),
        ...(loan.pagesBack ? { pages: loan.pagesBack } : {}),
      };
    case 'declined':
      return { ...base, t: 'decline' };
    default:
      return null;
  }
}

// Dates

export type ReturnByChoice = 'none' | '1m' | '3m' | '6m' | { at: number };
const MONTHS = { '1m': 1, '3m': 3, '6m': 6 } as const;

/** The end of the local day the choice lands on, or null for no date. */
export function returnByFrom(
  choice: ReturnByChoice,
  now: number,
  timeZone: string,
): number | null {
  if (choice === 'none') return null;
  if (typeof choice === 'object') return choice.at;
  const [y, m, d] = localDate(now, timeZone).split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + MONTHS[choice], 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return localTime(target.toISOString().slice(0, 10), 24 * 60 - 1, timeZone);
}

function shortDate(at: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(at);
}

/** The friend waits for your answer: a book offered to you, or yours being given back. */
export const waitsForMe = (
  loan: Pick<Loan, 'restored' | 'role' | 'state'>,
): boolean =>
  !loan.restored &&
  ((loan.role === 'borrower' && loan.state === 'offered') ||
    (loan.role === 'lender' && loan.state === 'giving_back'));

/** "Return by 3 Feb", or once past "Return by was 3 Feb". Never "overdue". */
export function dueLabel(
  returnBy: number | null,
  now: number,
  timeZone: string,
): string | null {
  if (returnBy === null) return null;
  const date = shortDate(returnBy, timeZone);
  return now > returnBy ? `Was due back ${date}` : `Due back ${date}`;
}

/** When to remind this side: a few days before Return by for the lender, a week for the borrower. */
export function loanReminderTime(loan: Loan, now: number): number | null {
  if (loan.returnBy === null || loan.state !== 'active' || loan.restored)
    return null;
  const days =
    loan.role === 'lender' ? LENDER_REMINDER_DAYS : BORROWER_REMINDER_DAYS;
  const at = loan.returnBy - days * DAY_MS;
  return at > now ? at : null;
}

/** The friendship ends before the book is due back, or there is no date to cover. */
export function needsFriendshipExtension(
  lapsesAt: number,
  returnBy: number | null,
): boolean {
  return returnBy === null || lapsesAt < returnBy;
}

// Matching

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const sameWork = (b: LibraryBook, title: string, author: string) =>
  norm(b.title) === norm(title) && norm(b.author) === norm(author);

/** Another loan to this phone of the same copy: the same friend, the same ISBN. */
const sameCopy = (loan: Loan) => (l: Loan) =>
  l.id !== loan.id &&
  l.role === 'borrower' &&
  !l.restored &&
  l.peer.address !== null &&
  l.peer.address === loan.peer.address &&
  l.edition.isbn === loan.edition.isbn;

const withMe = (l: Loan) => l.state === 'active' || l.state === 'giving_back';

/**
 * Loans of the same copy this phone still has open. The friend lending it again means they are over:
 * their end never got here.
 */
export const staleLoans = (loans: readonly Loan[], loan: Loan): Loan[] =>
  loans.filter(sameCopy(loan)).filter(withMe);

/** Pairs of open loans of one copy, left by a phone before this was seen to: the older one is over. */
export const doubledLoans = (
  loans: readonly Loan[],
): { over: Loan; on: Loan }[] =>
  loans.filter(withMe).flatMap(over => {
    const on = staleLoans(loans, over)
      .filter(l => over.role === 'borrower' && l.createdAt > over.createdAt)
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    return on ? [{ over, on }] : [];
  });

/**
 * The book this copy was on the borrower's shelf the last time the same friend lent it, or null: a
 * lent book is a book of its own (1.2), but the same copy borrowed again goes on where it was, also
 * when this phone never heard that it had gone back.
 */
export function borrowedBefore<B extends Pick<LibraryBook, 'id' | 'borrowed'>>(
  books: readonly B[],
  loans: readonly Loan[],
  loan: Loan,
): B | null {
  const before = loans
    .filter(sameCopy(loan))
    .filter(l => l.state === 'returned' || withMe(l));
  return (
    books.find(b => b.borrowed && before.some(l => l.bookId === b.id)) ?? null
  );
}

export type ScanMatch =
  | { kind: 'owned'; book: LibraryBook }
  | { kind: 'unowned'; book: LibraryBook }
  | { kind: 'otherEdition'; book: LibraryBook }
  | { kind: 'noIsbn'; book: LibraryBook }
  | { kind: 'new' };

/** What a scan at lend time finds on the lender's shelf. Title and author come from the lookup. */
export function matchScan(
  all: LibraryBook[],
  isbn: string,
  title?: string,
  author?: string,
): ScanMatch {
  // Someone else's copy is never the one in hand to lend (1.2).
  // Nor a Stoddle pick, which is no copy at all.
  const books = all.filter(b => !b.borrowed && !b.stoddle);
  const same = books.find(b => b.isbn === isbn);
  if (same)
    return same.owned
      ? { kind: 'owned', book: same }
      : { kind: 'unowned', book: same };
  if (title && author) {
    const work = books.filter(b => sameWork(b, title, author));
    const noIsbn = work.find(b => b.isbn === null);
    if (noIsbn) return { kind: 'noIsbn', book: noIsbn };
    if (work[0]) return { kind: 'otherEdition', book: work[0] };
  }
  return { kind: 'new' };
}

export type LendStep =
  | 'ready'
  | 'confirmOwned'
  | 'confirmSame'
  | 'otherEdition'
  | 'addNow'
  | 'addFirst';

/**
 * What the lend flow does after the scan. `complete`: the lookup gave a title, author and page
 * count, so a new book can be added on the spot; otherwise the reader fills the add form first.
 */
export function lendStep(match: ScanMatch, complete: boolean): LendStep {
  switch (match.kind) {
    case 'owned':
      return 'ready';
    case 'unowned':
      return 'confirmOwned';
    case 'noIsbn':
      return 'confirmSame';
    case 'otherEdition':
      return complete ? 'otherEdition' : 'addFirst';
    case 'new':
      return complete ? 'addNow' : 'addFirst';
  }
}

// Labels

function seenLabel(at: number, now: number, timeZone: string): string {
  const days = Math.round(
    (Date.parse(localDate(now, timeZone)) -
      Date.parse(localDate(at, timeZone))) /
      DAY_MS,
  );
  if (days <= 0) return 'seen today';
  if (days === 1) return 'seen yesterday';
  return `seen ${days} days ago`;
}

function editionLabel(e: LoanEdition): string {
  const facts = [e.publisher, e.published].filter(Boolean).join(', ');
  return facts ? `${e.title} (${facts})` : e.title;
}

/** The loan's line on the book and in the chat. */
export function loanLineText(
  loan: Loan,
  now: number,
  timeZone: string,
): string {
  const name = loan.peer.name || 'your friend';
  if (loan.role === 'lender') {
    switch (loan.state) {
      case 'offered':
        return `Offered to ${name}`;
      case 'giving_back':
        return `${name} is giving back ${loan.edition.title}`;
      case 'returned':
        return `Back from ${name}`;
      case 'declined':
        return `${name} said no thanks`;
      case 'withdrawn':
        return 'Offer withdrawn';
      default: {
        const parts = [`Lent to ${name}`];
        if (loan.progress)
          parts.push(
            `page ${loan.progress.page} of ${loan.progress.totalPages}`,
          );
        if (loan.progressAt !== null)
          parts.push(seenLabel(loan.progressAt, now, timeZone));
        return parts.join(' · ');
      }
    }
  }
  switch (loan.state) {
    case 'offered':
      return `${name} wants to lend you ${editionLabel(loan.edition)}`;
    case 'giving_back':
      return `Giving back to ${name}`;
    case 'returned':
      return `Returned to ${name}`;
    case 'declined':
      return `You said no thanks to ${name}`;
    case 'withdrawn':
      return `${name} withdrew the offer`;
    default:
      return `Borrowed from ${name}`;
  }
}

/** A returned loan in the book's history: "Lent to Ana, Jan–Mar". Null for loans never made. */
export function historyLine(loan: Loan, timeZone: string): string | null {
  if (loan.state !== 'returned' || loan.closedAt === null) return null;
  const month = (at: number) =>
    new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone }).format(at);
  const from = month(loan.createdAt);
  const to = month(loan.closedAt);
  const span = from === to ? from : `${from}–${to}`;
  const name = loan.peer.name || 'a friend';
  return loan.role === 'lender'
    ? `Lent to ${name}, ${span}`
    : `Borrowed from ${name}, ${span}`;
}

export type LeftKind = 'quote' | 'word' | 'review' | 'note';
/** One thing a friend left, by its place among theirs. */
export const leftKey = (kind: LeftKind, i = 0): string => `${kind} ${i}`;

/** One thing that came back with a book, as What came back lists it. */
export interface LeftThing {
  key: string;
  title: string;
  subtitle: string;
  /** What it is inside a sentence: "the word “Chagrin”". */
  called: string;
}

/** Everything a friend left besides pages, each with its `leftKey`. */
export function leftThings(extras: LoanExtras): LeftThing[] {
  const { rating, review, quotes = [], words = [], notes = [] } = extras;
  const where = (what: string, page: number | null) =>
    page === null ? what : `${what}, page ${page}`;
  const stars = rating === undefined ? null : `${rating} of 5`;
  return [
    ...quotes.map(({ text, page }, i) => ({
      key: leftKey('quote', i),
      title: inQuotes(text),
      subtitle: where('Quote', page),
      called: page === null ? 'a quote' : `the quote on page ${page}`,
    })),
    ...words.map(({ word, page }, i) => ({
      key: leftKey('word', i),
      title: word,
      subtitle: where('Word', page),
      called: `the word “${word}”`,
    })),
    ...(review || stars
      ? [
          {
            key: leftKey('review'),
            title: review ? review : 'Rating',
            subtitle: review
              ? ['Review', stars].filter(Boolean).join(', ')
              : stars ?? '',
            called: review ? 'the review' : 'the rating',
          },
        ]
      : []),
    ...notes.map((note, i) => ({
      key: leftKey('note', i),
      title: note,
      subtitle: 'Note',
      called: 'a note',
    })),
  ];
}

/** What the owner said yes to. The rest is gone from this phone. */
export function keptOf(
  extras: LoanExtras,
  keep: ReadonlySet<string>,
): LoanExtras {
  const { rating, review, quotes, words, notes } = extras;
  const kept = <T>(kind: LeftKind, all: T[] | undefined) =>
    (all ?? []).filter((_, i) => keep.has(leftKey(kind, i)));
  const some = <T>(all: T[]) => (all.length > 0 ? all : undefined);
  const said = keep.has(leftKey('review'));
  const next = {
    rating: said ? rating : undefined,
    review: said ? review : undefined,
    quotes: some(kept('quote', quotes)),
    words: some(kept('word', words)),
    notes: some(kept('note', notes)),
  };
  return Object.fromEntries(
    Object.entries(next).filter(([, value]) => value !== undefined),
  );
}

/** "Page 212 and the word “Chagrin”"; past three, the first two and how many more. */
export function namedTogether(called: readonly string[]): string {
  const said =
    called.length > 3
      ? [...called.slice(0, 2), `${called.length - 2} more`]
      : [...called];
  const last = said.pop() ?? '';
  return capitalised(said.length > 0 ? `${said.join(', ')} and ${last}` : last);
}

/** What a friend left, without what the owner took out of the book. */
export function stillIn(extras: LoanExtras): LoanExtras {
  if (extras.ask) return {};
  const out = new Set(extras.out ?? []);
  if (out.size === 0) return extras;
  const { rating, review, quotes, words, notes } = extras;
  const rest: LoanExtras = {};
  if (!out.has(leftKey('review'))) {
    if (rating !== undefined) rest.rating = rating;
    if (review !== undefined) rest.review = review;
  }
  if (quotes)
    rest.quotes = quotes.filter((_, i) => !out.has(leftKey('quote', i)));
  if (words) rest.words = words.filter((_, i) => !out.has(leftKey('word', i)));
  if (notes) rest.notes = notes.filter((_, i) => !out.has(leftKey('note', i)));
  return rest;
}

/** A friend's things with one taken out of the book, or put back in. */
export function leftWith(
  extras: LoanExtras,
  key: string,
  isIn: boolean,
): LoanExtras {
  const others = (extras.out ?? []).filter(k => k !== key);
  return { ...extras, out: isIn ? others : [...others, key] };
}

/** The loans whose borrower lets later readers see what they left. */
export const passedOn = (loans: readonly Loan[], bookId: string): Loan[] =>
  loans
    .filter(
      l => l.role === 'lender' && l.bookId === bookId && l.pass?.later === true,
    )
    .sort((a, b) => a.createdAt - b.createdAt);

/** How many quotes and words friends left in a book when they gave it back. */
export function leftInCopy(
  loans: readonly Loan[],
  bookId: string,
): { quotes: number; words: number } {
  const left = loans.filter(l => l.role === 'lender' && l.bookId === bookId);
  const sum = (of: (x: LoanExtras) => unknown[] | undefined) =>
    left.reduce(
      (n, l) => n + (l.extras ? of(stillIn(l.extras))?.length ?? 0 : 0),
      0,
    );
  return { quotes: sum(x => x.quotes), words: sum(x => x.words) };
}

// The Lent shelf

/**
 * The books lent out now, newest loan first: on the Lent shelf at the bottom of Log (2026-12-02),
 * once the friend has accepted it and until it is back (with the friend, or on its way). An offer
 * not yet accepted stays off the shelf (user, 2026-12-02).
 */
export const lentOut = (loans: Loan[], books: LibraryBook[]) =>
  withTheFriend('lender', loans, books);

/**
 * The books on the other shelves: a copy lent out is on Lent alone (user's decision 2026-12-27). Its
 * own shelf, progress and dates aren't touched, so once it is home it stands where it stood.
 */
export function notLentOut(loans: Loan[], books: LibraryBook[]): LibraryBook[] {
  const lent = new Set(lentOut(loans, books).map(({ book }) => book.id));
  return lent.size === 0 ? books : books.filter(b => !lent.has(b.id));
}

/**
 * The books borrowed now, newest loan first: on the Borrowed shelf, above Lent (1.2, user's decision
 * 2026-12-25). Each stays on its own shelf too, from Accept until it is back.
 */
export const borrowedNow = (loans: Loan[], books: LibraryBook[]) =>
  withTheFriend('borrower', loans, books);

/** The open loan a book is borrowed on, or null. */
export const borrowedOn = (loans: Loan[], bookId: string): Loan | null =>
  loans.find(
    l =>
      l.role === 'borrower' &&
      l.bookId === bookId &&
      (l.state === 'active' || l.state === 'giving_back'),
  ) ?? null;

function withTheFriend(
  role: Loan['role'],
  loans: Loan[],
  books: LibraryBook[],
): { book: LibraryBook; loan: Loan }[] {
  const out: { book: LibraryBook; loan: Loan }[] = [];
  const seen = new Set<string>();
  const open = loans
    .filter(
      l =>
        l.role === role && (l.state === 'active' || l.state === 'giving_back'),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  for (const loan of open) {
    const book = books.find(b => b.id === loan.bookId);
    if (!book || seen.has(book.id)) continue;
    seen.add(book.id);
    out.push({ book, loan });
  }
  return out;
}

/** Who has a lent book, under its cover on the Lent shelf. */
export function lentShelfCaption(loan: Loan): string {
  const name = loan.peer.name || 'your friend';
  return loan.state === 'giving_back'
    ? `${capitalised(name)} is giving it back`
    : `With ${name}`;
}

/** Whose a borrowed book is, under its cover on the Borrowed shelf. */
export function borrowedShelfCaption(loan: Loan): string {
  const name = loan.peer.name || 'your friend';
  return loan.state === 'giving_back'
    ? `Going back to ${name}`
    : `From ${name}`;
}

/** "Jonah's copy": the badge on a borrowed book. */
export const copyOf = (loan: Loan): string =>
  `${capitalised(loan.peer.name || 'your friend')}'s copy`;

const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Lent on 3 Feb": when the loan began. */
export function lentSinceLabel(loan: Loan, timeZone: string): string {
  return `Lent on ${shortDate(loan.createdAt, timeZone)}`;
}

export type LendableState = 'ready' | 'lent' | 'needsScan';
export interface LendableBook {
  book: LibraryBook;
  state: LendableState;
  /** The borrower's name, when the book is out on loan. */
  lentTo?: string;
}

/**
 * The books you own, for the Lend list (2026-12-02). Ready: it can be lent now. Lent: an open
 * loan has it out. NeedsScan: owned but with no ISBN or page count, so the copy in hand must be
 * scanned first. The same checks as the lender's side of a loan. Ready books come first.
 */
export function lendableBooks(
  books: LibraryBook[],
  loans: Loan[],
): LendableBook[] {
  const out = new Map<string, Loan>();
  for (const l of loans)
    if (l.role === 'lender' && isOpen(l)) out.set(l.bookId, l);
  const rank: Record<LendableState, number> = {
    ready: 0,
    lent: 1,
    needsScan: 2,
  };
  return books
    .filter(b => b.owned && !b.stoddle)
    .map((book): LendableBook => {
      const open = out.get(book.id);
      if (open) return { book, state: 'lent', lentTo: open.peer.name };
      const complete = Boolean(book.isbn) && book.totalPages >= 1;
      return { book, state: complete ? 'ready' : 'needsScan' };
    })
    .sort(
      (a, b) =>
        rank[a.state] - rank[b.state] ||
        a.book.title.localeCompare(b.book.title),
    );
}
