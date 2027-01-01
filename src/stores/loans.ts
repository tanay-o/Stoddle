// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lending (2026-12-02): books lent to friends and borrowed from them. The two phones agree through
 * loan signals sent as direct messages (`domain/loans.ts`), which never show as chat; each side
 * resends its latest snapshot when the two meet. A loan keeps its own copy of the peer, so it keeps
 * working until the book is back even if the friendship ends.
 */
import { useMemo } from 'react';
import { create } from 'zustand';
import { ulid } from 'ulid';

import { listFriends } from '../data/friends';
import { kvDelete, kvGet, kvSet } from '../data/kv';
import { bookLookup } from '../data/bookLookup';
import { copyFront } from '../data/bookCopies';
import {
  deleteBook,
  isUntouched,
  putLentCover,
  updateBook,
} from '../data/library';
import { getLoan, listLoans, loansWithPeer, upsertLoan } from '../data/loans';
import { listQuotes } from '../data/quotes';
import { listWords } from '../data/words';
import { friendState } from '../domain/friends';
import { fileNameOf } from '../domain/loanFiles';
import { coversAllowed } from '../domain/look';
import type { CardFields } from '../domain/friends';
import {
  applyLoanSignal,
  borrowedBefore,
  doubledLoans,
  notLentOut,
  encodeLoanSignal,
  isOpen,
  keptOf,
  leftWith,
  snapshotFor,
  staleLoans,
} from '../domain/loans';
import type {
  Loan,
  LoanExtras,
  LoanPass,
  LoanPeer,
  LoanProgress,
  LoanSignal,
} from '../domain/loans';
import type { LibraryBook } from '../domain/library';
import type { ShareCard } from '../domain/shareCard';
import { fieldsToCard } from '../domain/shareCard';
import { myCard } from './friends';
import { useAppearance } from './appearance';
import { noteArrival } from './arrivals';
import { useIdentity } from './identity';
import {
  SEND_NOTHING,
  answerPages,
  comingFor,
  attachLoanFiles,
  haveOf,
  heardFrom,
  heardHave,
  heardMoving,
  keepCover,
  loanOfFile,
  noteAgreed,
  noteMoving,
  packLeft,
  packLoan,
  sendNext,
  transferNow,
  unpackLoan,
  useLoanFiles,
} from './loanFiles';
import type { LendPick, WaitingPage } from './loanFiles';
import { pageOf, sessionsOf, useLibrary, useShownBooks } from './library';
import { useNearby } from './nearby';
import type { SendPriority } from '../mesh/MeshService';
import { services } from './services';

const warn = (error: unknown) => console.warn('[loans]', error);
/** A closed loan is still resent this long, so the other phone hears how it ended. */
const RESEND_CLOSED_MS = 30 * 86_400_000;
const MAX_ITEMS = 50;
const MAX_TEXT = 2000;
const afterKey = (id: string) => `loan_after_${id}`;
/** The SDK's ids of the offers sent for a loan nobody has answered, for taking them back. */
const offerKey = (id: string) => `loan_offer_${id}`;

export type LendError =
  | 'NO_PAGES'
  | 'NOT_FRIEND'
  | 'NOT_OWNED'
  | 'NO_ISBN'
  | 'ALREADY_LENT'
  | 'NO_BOOK';
export type AfterReturn = 'finished' | 'dnf' | 'keep';
export type GiveBackPick = Record<
  'rating' | 'review' | 'quotes' | 'notes' | 'words',
  boolean
>;

interface LoansState {
  loans: Loan[];
  /** Returned borrowed books whose reader has chosen Finished, Didn't finish or Keep it. */
  afterDone: Record<string, true>;
  /** How far each lent cover has gone, in percent, by loan id. */
  coverProgress: Record<string, number>;
  load(): Promise<void>;
  reset(): void;
  /** The book's open loan, else its newest. */
  byBook(bookId: string): Loan | null;
  /** Offers waiting for my answer. */
  incoming(): Loan[];
  /** Returned borrowed books, unfinished, that still need my choice. */
  needsAfterReturn(): Loan[];
  lend(input: {
    bookId: string;
    friend: string;
    returnBy: number | null;
    coverId?: number | null;
    /** What goes with the book, once they accept. */
    send?: LendPick;
  }): Promise<{ ok: true; id: string } | { ok: false; error: LendError }>;
  withdraw(id: string): Promise<void>;
  setReturnBy(id: string, returnBy: number | null): Promise<void>;
  markReturned(id: string): Promise<void>;
  confirmGiveBack(id: string, gotIt: boolean): Promise<void>;
  accept(id: string): Promise<void>;
  decline(id: string): Promise<void>;
  /** Whether the lender sees the page I'm on. */
  showPage(id: string, shown: boolean): Promise<void>;
  giveBack(
    id: string,
    pick: GiveBackPick,
    /** The reader's own pages that go with it, and what later readers may see. */
    more?: { pages: string[]; pass: LoanPass },
  ): Promise<void>;
  /** The owner's answer to what came back: what is kept goes in the book, the rest is deleted. */
  putInBook(
    id: string,
    shown: readonly WaitingPage[],
    keep: ReadonlySet<string>,
  ): Promise<void>;
  /** Takes one thing a friend left out of the owner's book, or puts it back in (`leftKey`). */
  keepLeft(id: string, key: string, isIn: boolean): Promise<void>;
  afterReturn(id: string, choice: AfterReturn): Promise<void>;
}

const EMPTY = {
  loans: [] as Loan[],
  afterDone: {} as Record<string, true>,
  coverProgress: {} as Record<string, number>,
};

async function db() {
  return services().db;
}

async function offersSent(id: string): Promise<string[]> {
  const kept = await kvGet(await db(), offerKey(id));
  return kept ? kept.split(' ') : [];
}

/** Drops the offers of a loan that are still waiting on this phone. */
async function dropOffers(id: string): Promise<void> {
  const { mesh } = services();
  for (const sdkId of await offersSent(id))
    await mesh.cancelMessage(sdkId).catch(warn);
  await kvDelete(await db(), offerKey(id));
}

/** A step the other reader is waiting on goes first; resends and progress go last. */
async function send(
  loan: Loan,
  signal: LoanSignal | null,
  priority: SendPriority = 'high',
  live = false,
): Promise<void> {
  if (!signal || !loan.peer.address || loan.restored) return;
  const coming = comingFor(loan.id);
  const sdkId = await services().mesh.sendDirect(
    loan.peer.address,
    encodeLoanSignal({
      ...signal,
      have: haveOf(loan.id),
      ...(coming ? { coming } : {}),
    }),
    { priority, live },
  );
  if (signal.t === 'offer')
    await kvSet(
      await db(),
      offerKey(loan.id),
      [...(await offersSent(loan.id)), sdkId].join(' '),
    );
}

/** How often a loan's state is resent to one reader, however often they come in range. */
export const RESEND_EVERY_MS = 10 * 60_000;
/** When each reader was last sent every loan's state. */
const resentAt = new Map<string, number>();
/** How long a yes waits to be answered before it goes again, and how often it does. */
export const YES_AGAIN_MS = 30_000;
const YES_TRIES = 5;
/** Loans said yes to whose lender hasn't been heard from since. */
const unheard = new Map<string, ReturnType<typeof setTimeout>>();

function heardYes(id: string): void {
  clearTimeout(unheard.get(id));
  unheard.delete(id);
}

/** Says yes again while the lender is near and silent. Apart, `resendTo` does it when they meet. */
function sayYesAgain(id: string, left = YES_TRIES): void {
  heardYes(id);
  if (left === 0) return;
  const timer = setTimeout(() => {
    (async () => {
      const loan = await getLoan(await db(), id);
      if (!unheard.has(id) || loan?.state !== 'active') return heardYes(id);
      const { address } = loan.peer;
      if (address && useNearby.getState().present.includes(address))
        await send(loan, { rc: 'loan', id, t: 'accept' }).catch(warn);
      sayYesAgain(id, left - 1);
    })().catch(warn);
  }, YES_AGAIN_MS);
  // Under Jest a timer would hold the run open.
  (timer as { unref?: () => void }).unref?.();
  unheard.set(id, timer);
}

/** Forgets resend times (tests, and a reset phone). */
export function resetLoanResends(): void {
  resentAt.clear();
  for (const id of [...unheard.keys()]) heardYes(id);
}

async function save(loan: Loan): Promise<void> {
  await upsertLoan(await db(), loan);
  await useLoans.getState().load();
}

function peerOf(address: string, card: ShareCard | null): LoanPeer {
  return {
    address,
    name: card?.name ?? '',
    emoji: card?.symbol ?? '',
    colour: card?.colour ?? '',
  };
}

const fromCard = (profileId: string): CardFields => myCard(profileId);

/** What the borrower's own log says about the book now. */
function progressOf(bookId: string): LoanProgress | null {
  const { books, sessions } = useLibrary.getState();
  const book = books.find(b => b.id === bookId);
  if (!book) return null;
  const ended = sessionsOf(sessions, bookId).map(s => s.endedAt);
  return {
    page: pageOf(book),
    totalPages: book.totalPages,
    status: book.status,
    lastReadAt: ended.length ? Math.max(...ended) : null,
  };
}

const sameProgress = (a: LoanProgress | null, b: LoanProgress | null) =>
  JSON.stringify(a) === JSON.stringify(b);

async function extrasFor(
  bookId: string,
  pick: GiveBackPick,
): Promise<LoanExtras> {
  const { books, sessions } = useLibrary.getState();
  const book = books.find(b => b.id === bookId);
  const notes = sessions.filter(s => s.bookId === bookId).map(s => s.notes);
  const clip = (s: string) => s.slice(0, MAX_TEXT);
  const out: LoanExtras = {};
  if (pick.rating && book?.rating != null) out.rating = book.rating;
  if (pick.review && book?.review) out.review = clip(book.review);
  if (pick.quotes) {
    const own = (await listQuotes(await db())).filter(
      q => q.bookId === bookId && !q.draft,
    );
    const quotes = [
      ...own.map(q => ({ text: clip(q.text), page: q.page })),
      ...notes
        .filter(n => n.quote)
        .map(n => ({ text: clip(n.quote ?? ''), page: n.quotePage })),
    ].slice(0, MAX_ITEMS);
    if (quotes.length) out.quotes = quotes;
  }
  if (pick.notes) {
    const texts = notes
      .flatMap(n => (n.note ? [clip(n.note)] : []))
      .slice(0, MAX_ITEMS);
    if (texts.length) out.notes = texts;
  }
  if (pick.words) {
    const words = (await listWords(await db()))
      .filter(w => w.bookId === bookId)
      .map(w => ({
        word: w.word.slice(0, 200),
        meaning: w.meaning ? clip(w.meaning) : null,
        page: w.page,
      }))
      .slice(0, MAX_ITEMS);
    if (words.length) out.words = words;
  }
  return out;
}

export const useLoans = create<LoansState>()((set, get) => ({
  ...EMPTY,

  async load() {
    const all = await listLoans(await db());
    const afterDone: Record<string, true> = {};
    for (const l of all)
      if (
        l.role === 'borrower' &&
        l.state === 'returned' &&
        (await kvGet(await db(), afterKey(l.id)))
      )
        afterDone[l.id] = true;
    await useLoanFiles.getState().load();
    set({ loans: all, afterDone });
  },

  reset() {
    resetLoanResends();
    useLoanFiles.getState().reset();
    set(EMPTY);
  },

  byBook(bookId) {
    const mine = get().loans.filter(l => l.bookId === bookId);
    return mine.find(isOpen) ?? mine[0] ?? null;
  },

  incoming() {
    return get().loans.filter(
      l => l.role === 'borrower' && l.state === 'offered',
    );
  },

  needsAfterReturn() {
    const { books } = useLibrary.getState();
    return get().loans.filter(l => {
      if (l.role !== 'borrower' || l.state !== 'returned' || l.restored)
        return false;
      if (get().afterDone[l.id]) return false;
      const status = books.find(b => b.id === l.bookId)?.status;
      return status !== undefined && status !== 'finished' && status !== 'dnf';
    });
  },

  async lend({
    bookId,
    friend,
    returnBy,
    coverId = null,
    send: pick = SEND_NOTHING,
  }) {
    const now = Date.now();
    const friends = await listFriends(await db());
    const f = friends.find(x => x.address === friend);
    if (!f || friendState(f, now) !== 'active')
      return { ok: false, error: 'NOT_FRIEND' };
    const book = useLibrary.getState().books.find(b => b.id === bookId);
    if (!book) return { ok: false, error: 'NO_BOOK' };
    if (!book.owned) return { ok: false, error: 'NOT_OWNED' };
    if (!book.isbn) return { ok: false, error: 'NO_ISBN' };
    if (book.totalPages < 1) return { ok: false, error: 'NO_PAGES' };
    if (
      get().loans.some(
        l => l.bookId === bookId && l.role === 'lender' && isOpen(l),
      )
    )
      return { ok: false, error: 'ALREADY_LENT' };
    const details = useLibrary.getState().details[bookId];
    const loan: Loan = {
      id: ulid(now, Math.random),
      bookId,
      role: 'lender',
      peer: peerOf(friend, f.card),
      profileId: f.profileId,
      edition: {
        isbn: book.isbn,
        title: book.title,
        author: book.author,
        totalPages: book.totalPages,
        published: details?.published ?? null,
        publisher: details?.publisher ?? null,
        coverId,
        ...(details?.edition?.size ? { size: details.edition.size } : {}),
      },
      state: 'offered',
      returnBy,
      progress: null,
      progressAt: null,
      extras: null,
      coverFileId: null,
      restored: false,
      createdAt: now,
      closedAt: null,
    };
    await save(loan);
    await packLoan(loan, pick, get().loans);
    await send(loan, snapshotFor(loan, fromCard(loan.profileId))).catch(warn);
    return { ok: true, id: loan.id };
  },

  async withdraw(id) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'lender' || loan.state !== 'offered') return;
    const next: Loan = { ...loan, state: 'withdrawn', closedAt: Date.now() };
    await save(next);
    await unpackLoan(next);
    await dropOffers(id);
    // Still said: a copy of the offer may have left before it was dropped.
    await send(next, { rc: 'loan', id, t: 'withdraw' }).catch(warn);
  },

  async setReturnBy(id, returnBy) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'lender' || !isOpen(loan)) return;
    const next = { ...loan, returnBy };
    await save(next);
    await send(next, snapshotFor(next, fromCard(next.profileId))).catch(warn);
  },

  async markReturned(id) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'lender' || !isOpen(loan)) return;
    // An offer never accepted is withdrawn rather than returned.
    if (loan.state === 'offered') {
      await get().withdraw(id);
      return;
    }
    const next: Loan = { ...loan, state: 'returned', closedAt: Date.now() };
    await save(next);
    await unpackLoan(next);
    await send(next, { rc: 'loan', id, t: 'returned' }).catch(warn);
  },

  async confirmGiveBack(id, gotIt) {
    if (gotIt) await get().markReturned(id);
  },

  async accept(id) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'borrower' || loan.state !== 'offered') return;
    const library = useLibrary.getState();
    const e = loan.edition;
    let bookId: string;
    // A book of its own, also beside the reader's copy of the same one (1.2).
    const before = borrowedBefore(library.books, get().loans, loan);
    if (before) {
      bookId = before.id;
      if (before.status !== 'reading') await library.move(bookId, 'reading');
    } else {
      // Added without the ISBN first: an ISBN pays Bloom for a scan, and this one wasn't scanned.
      const added = await library.addBook({
        title: e.title,
        author: e.author,
        totalPages: e.totalPages,
        status: 'reading',
        borrowed: true,
      });
      if (!added.ok) return;
      bookId = added.id;
      await useLibrary.getState().refresh();
      const book = useLibrary.getState().books.find(b => b.id === bookId);
      if (book) await updateBook(await db(), { ...book, isbn: e.isbn });
      await useLibrary.getState().refresh();
    }
    const next: Loan = {
      ...loan,
      bookId,
      state: 'active',
      progress: progressOf(bookId),
    };
    for (const stale of staleLoans(get().loans, loan)) await endStale(stale);
    await save(next);
    sayYesAgain(id);
    await send(next, { rc: 'loan', id, t: 'accept' }).catch(warn);
    if (next.progress) await send(next, snapshotFor(next)).catch(warn);
  },

  async decline(id) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'borrower' || loan.state !== 'offered') return;
    const next: Loan = { ...loan, state: 'declined', closedAt: Date.now() };
    await save(next);
    await send(next, { rc: 'loan', id, t: 'decline' }).catch(warn);
  },

  async showPage(id, shown) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'borrower' || loan.state !== 'active') return;
    const next: Loan = {
      ...loan,
      pageHidden: !shown,
      progress: shown ? progressOf(loan.bookId) : null,
    };
    await save(next);
    await send(next, snapshotFor(next)).catch(warn);
  },

  async giveBack(id, pick, more) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'borrower' || loan.state !== 'active') return;
    const extras = await extrasFor(loan.bookId, pick);
    const pagesBack = await packLeft(loan, more?.pages ?? []);
    const next: Loan = {
      ...loan,
      state: 'giving_back',
      extras,
      ...(pagesBack > 0 ? { pagesBack } : {}),
      ...(more?.pass.later ? { pass: more.pass } : {}),
    };
    await save(next);
    await send(next, snapshotFor(next)).catch(warn);
    if (next.peer.address) await sendNext(next.peer.address).catch(warn);
  },

  async putInBook(id, shown, keep) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'lender') return;
    await answerPages(loan, shown, keep);
    if (loan.extras?.ask)
      await save({ ...loan, extras: keptOf(loan.extras, keep) });
  },

  async keepLeft(id, key, isIn) {
    const loan = await getLoan(await db(), id);
    if (!loan?.extras || loan.role !== 'lender') return;
    await save({ ...loan, extras: leftWith(loan.extras, key, isIn) });
  },

  async afterReturn(id, choice) {
    const loan = await getLoan(await db(), id);
    if (!loan || loan.role !== 'borrower') return;
    const library = useLibrary.getState();
    const book = library.books.find(b => b.id === loan.bookId);
    if (book && choice === 'finished')
      await library.finish(book.id, {
        rating: book.rating,
        review: book.review,
      });
    if (book && choice === 'dnf') await library.stop(book.id, null);
    await kvSet(await db(), afterKey(id), choice);
    await get().load();
  },
}));
/** The books on Shelf's own shelves: those shown, but for the copies lent out, which are on Lent. */
export function useShelfBooks(): LibraryBook[] {
  const books = useShownBooks();
  const loans = useLoans(state => state.loans);
  return useMemo(() => notLentOut(loans, books), [loans, books]);
}

const sameComing = (a: Loan['coming'], b: Loan['coming']) =>
  a?.files === b?.files && a?.bytes === b?.bytes && a?.all === b?.all;

/**
 * Tells the other phone how far this one's files are, for its bar. `live` while they go: the next
 * word replaces it, so one that can't go now is dropped rather than queued behind the files.
 */
async function tellMoving(id: string, live: boolean): Promise<void> {
  const loan = await getLoan(await db(), id);
  const now = loan && transferNow(loan);
  if (!loan?.peerFiles || now?.way !== 'out') return;
  noteMoving(loan);
  const said = send(
    loan,
    { rc: 'loan', id, t: 'moving', bytes: now.moved },
    'high',
    live,
  );
  // Out of reach is no fault here.
  await (live ? said.catch(() => {}) : said);
}

/** A loan signal from `from`, already past the block check. */
export async function handleLoanSignal(
  from: string,
  s: LoanSignal,
  at: number,
): Promise<void> {
  let known = await getLoan(await db(), s.id);
  if (known && known.peer.address !== from) return;
  if (known) {
    heardFrom(from);
    if (known.role === 'borrower') heardYes(known.id);
  }
  if (known && s.have) {
    if (!known.peerFiles) {
      known = { ...known, peerFiles: true };
      await save(known);
    }
    // Read before the signal itself, which is dropped when it is a repeat.
    if (await heardHave(known, s.have)) {
      noteAgreed(known);
      // The last of it is there: their phone hears that this one knows.
      await tellMoving(known.id, false).catch(warn);
    }
  }
  if (known && s.coming && !sameComing(known.coming, s.coming)) {
    known = { ...known, coming: s.coming };
    await save(known);
    noteAgreed(known);
  }
  if (s.t === 'moving') {
    if (known) heardMoving(known, s.bytes);
    return;
  }
  const next = await takeSignal(known, from, s, at);
  if (next && next.role === 'borrower' && !isOpen(next)) await unpackLoan(next);
  if (next && next.role === 'lender' && next.state === 'declined')
    await unpackLoan(next);
  if (next?.role === 'lender' && next.state !== 'offered')
    await kvDelete(await db(), offerKey(next.id));
  if (known?.role === 'lender') await answerYes(known, next, s);
  if (known) await sendNext(from).catch(warn);
}

/**
 * The lender's word back to a yes, so both phones know the same: the loan is on, or it was taken back
 * before the yes got here. Without it one phone could keep a loan the other had ended.
 */
async function answerYes(
  known: Loan,
  next: Loan | null,
  s: LoanSignal,
): Promise<void> {
  const over = known.state === 'withdrawn' || known.state === 'returned';
  const open = s.t === 'accept' || s.t === 'progress' || s.t === 'giveback';
  const began = known.state === 'offered' && next !== null;
  if (!open || !(over || began || s.t === 'accept')) return;
  const loan = next ?? known;
  await send(loan, snapshotFor(loan, fromCard(loan.profileId))).catch(warn);
}

/** The loan as the signal left it, or null when it changed nothing. */
async function takeSignal(
  known: Loan | null,
  from: string,
  s: LoanSignal,
  at: number,
): Promise<Loan | null> {
  if (!known) {
    if (s.t !== 'offer') return null;
    const friends = await listFriends(await db());
    const f = friends.find(x => x.address === from);
    // Offers come only from friends (a lapsed one may still be renewing).
    if (!f || f.state === 'pending_in' || f.state === 'pending_out')
      return null;
    const created = applyLoanSignal(null, s, at);
    if (!created) return null;
    const card = s.from.name ? fieldsToCard(s.from) : f.card;
    const offered: Loan = {
      ...created,
      peer: peerOf(from, card),
      profileId: f.profileId,
      ...(s.have ? { peerFiles: true } : {}),
      ...(s.coming ? { coming: s.coming } : {}),
    };
    await save(offered);
    noteArrival();
    return offered;
  }
  const next = applyLoanSignal(known, s, at);
  if (!next) return null;
  await save(next);
  if (next.state === 'giving_back' && known.state !== 'giving_back')
    noteArrival();
  if (
    next.role === 'lender' &&
    known.state === 'offered' &&
    // A phone on 1.1 takes only the cover, and never says it has it.
    !next.peerFiles &&
    (next.state === 'active' || next.state === 'giving_back')
  )
    await sendCover(next).catch(warn);
  return next;
}

const JPEG_PREFIX = /^data:image\/(jpeg|png);base64,/;

/**
 * The lent copy's own cover goes to the borrower phone to phone, whichever cover the book wears
 * here (1.2: it used to send the worn one). A book not marked as owned has no copy on record, so
 * the cover it wears goes. No cover here, nothing is sent.
 */
async function sendCover(loan: Loan): Promise<void> {
  const image =
    (await copyFront(await db(), loan.bookId)) ??
    useLibrary.getState().covers[loan.bookId];
  if (!image || !loan.peer.address || !JPEG_PREFIX.test(image)) return;
  const fileId = await services().mesh.sendFile(
    loan.peer.address,
    image.replace(JPEG_PREFIX, ''),
    fileNameOf(loan.id, 'front'),
  );
  const fresh = await getLoan(await db(), loan.id);
  if (fresh) await save({ ...fresh, coverFileId: fileId });
}

/** Fallback: Open Library by the edition's cover id, online and unless Internet is Never. */
async function fetchCoverById(loan: Loan): Promise<void> {
  const coverId = loan.edition.coverId;
  if (!coverId || useLibrary.getState().covers[loan.bookId]) return;
  if (!coversAllowed(useAppearance.getState().internet)) return;
  const lookup = bookLookup();
  if (!(await lookup.online().catch(() => false))) return;
  const image = await lookup.cover(coverId).catch(() => null);
  if (image) await keepCover(loan.bookId, image);
}

/** Ends a loan whose end never got here. Its book goes on with the newer loan, so nothing is asked. */
async function endStale(loan: Loan): Promise<void> {
  const over: Loan = { ...loan, state: 'returned', closedAt: Date.now() };
  await kvSet(await db(), afterKey(loan.id), 'keep');
  await save(over);
  await unpackLoan(over);
}

/**
 * One copy on the shelf twice, both as the same friend's: made by phones before a loan's end was
 * sure to arrive. The older loan ends. The book nothing was logged in goes; with reading in both,
 * both stay, for the reader to merge.
 */
export async function tidyDoubledLoans(): Promise<void> {
  const database = await db();
  for (const { over, on } of doubledLoans(await listLoans(database))) {
    await endStale(over);
    if (over.bookId === on.bookId) continue;
    if (await isUntouched(database, over.bookId)) {
      await deleteBook(database, over.bookId);
    } else if (await isUntouched(database, on.bookId)) {
      await useLibrary.getState().refresh();
      const worn = useLibrary.getState().covers[on.bookId];
      await save({ ...on, bookId: over.bookId });
      if (worn) await putLentCover(database, over.bookId, worn);
      await deleteBook(database, on.bookId);
    }
  }
  await useLibrary.getState().refresh();
  await useLoans.getState().load();
}

/** Resends this side's latest state for every loan with someone just met. */
async function resendTo(address: string): Promise<void> {
  const now = Date.now();
  // A phone going in and out of range resends once every ten minutes (2026-12-05).
  if (now - (resentAt.get(address) ?? -Infinity) < RESEND_EVERY_MS) return;
  resentAt.set(address, now);
  for (const loan of await loansWithPeer(await db(), address)) {
    if (!isOpen(loan) && (loan.closedAt ?? 0) < now - RESEND_CLOSED_MS)
      continue;
    await send(loan, snapshotFor(loan, fromCard(loan.profileId)), 'low').catch(
      warn,
    );
  }
}

/** Sends progress for borrowed books whose log has moved on. */
async function sendProgress(): Promise<void> {
  for (const loan of useLoans.getState().loans) {
    if (loan.role !== 'borrower' || loan.state !== 'active') continue;
    if (loan.pageHidden) continue;
    const progress = progressOf(loan.bookId);
    if (!progress || sameProgress(progress, loan.progress)) continue;
    const next = { ...loan, progress };
    await upsertLoan(await db(), next);
    await send(
      next,
      {
        rc: 'loan',
        id: loan.id,
        t: 'progress',
        progress,
      },
      'low',
    ).catch(warn);
  }
  await useLoans.getState().load();
}

let attached = false;

/** Call once, before the mesh starts. Listens to the mesh configured now. */
export function attachLoans(): void {
  services().mesh.on('neighbor_seen', ({ address }) => {
    resendTo(address).catch(warn);
  });
  const mesh = services().mesh;
  mesh.on('file_progress', ({ fileId, percentage }) => {
    const loan = useLoans.getState().loans.find(l => l.coverFileId === fileId);
    if (loan)
      useLoans.setState(state => ({
        coverProgress: { ...state.coverProgress, [loan.id]: percentage },
      }));
  });
  attachLoanFiles(
    mesh,
    async loan => {
      // Says which files are here now, so the other phone goes on to the next.
      const said = snapshotFor(loan, fromCard(loan.profileId));
      noteAgreed(loan);
      await send(loan, said, 'low');
    },
    id => {
      tellMoving(id, true).catch(warn);
    },
  );
  mesh.on('file_receive_failed', ({ sender, fileName }) => {
    loanOfFile(sender, fileName)
      .then(found =>
        found?.kind === 'front' ? fetchCoverById(found.loan) : undefined,
      )
      .catch(warn);
  });
  // Apart again with no cover from the lender (none to send, or lost): fall back.
  mesh.on('neighbor_lost', ({ address }) => {
    for (const loan of useLoans.getState().loans)
      if (
        loan.role === 'borrower' &&
        loan.state === 'active' &&
        loan.peer.address === address
      )
        fetchCoverById(loan).catch(warn);
  });
  if (attached) return;
  attached = true;
  useLibrary.subscribe((now, previous) => {
    if (now.sessions !== previous.sessions || now.books !== previous.books)
      sendProgress().catch(warn);
  });
  const load = () => {
    if (useIdentity.getState().phase !== 'ready') return;
    useLoans
      .getState()
      .load()
      .then(() =>
        doubledLoans(useLoans.getState().loans).length > 0
          ? tidyDoubledLoans()
          : undefined,
      )
      .catch(warn);
  };
  load();
  useIdentity.subscribe((now, previous) => {
    if (now.phase === 'ready' && previous.phase !== 'ready') load();
    if (now.phase === 'onboarding' && previous.phase !== 'onboarding')
      useLoans.getState().reset();
  });
}

/**
 * Scanning the copy at lend time counts as "you scanned it": a book here without that ISBN (or
 * hand-marked, or imported) takes the scanned ISBN and becomes owned. Its log stays as it is.
 */
export async function adoptScan(bookId: string, isbn: string): Promise<void> {
  const book = useLibrary.getState().books.find(b => b.id === bookId);
  if (!book) return;
  if (book.isbn !== isbn) await updateBook(await db(), { ...book, isbn });
  await useLibrary.getState().setOwned(bookId, true);
  await useLibrary.getState().refresh();
}
