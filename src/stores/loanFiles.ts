// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Sending what goes with a lent book, both ways (1.2; `domain/loanFiles`). Files are written down
 * first, then go one at a time to each friend, because a phone drops some when many arrive at once.
 * One is finished only when the other phone's loan signals list it. Whatever is missing goes again
 * the next time the two meet, also after either app was closed.
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';

import { getCopy } from '../data/bookCopies';
import { pagesOfBook, putPage } from '../data/bookPages';
import { putCover, putLentCover } from '../data/library';
import {
  dropFiles,
  fileArrived,
  fileBody,
  fileDecided,
  filesIn,
  listLoanFiles,
  putFile,
} from '../data/loanFiles';
import type { LoanFileNote } from '../data/loanFiles';
import { getLoan, loansWithPeer } from '../data/loans';
import { SIDE_NAMES } from '../domain/bookCopy';
import { comingOf, speedOf, transferOf } from '../domain/loanTransfer';
import type { Coming, Transfer } from '../domain/loanTransfer';
import { placeName } from '../domain/pagePlace';
import type { OwnPage } from '../domain/bookPages';
import {
  MOST_FILES,
  MOST_PAGES,
  fileNameOf,
  fromBytes,
  lentPage,
  pageCameBack,
  readEarlier,
  readFileName,
  readInside,
  readLentPage,
  sendsFiles,
  takesFile,
  sizeOf,
  toBytes,
  waitingPages,
} from '../domain/loanFiles';
import type {
  EarlierReader,
  LentCopy,
  LentInside,
  LentPage,
  LoanFile,
  LoanFileKind,
} from '../domain/loanFiles';
import { passedOn, stillIn } from '../domain/loans';
import type { Loan, LoanExtras } from '../domain/loans';
import type { MeshService } from '../mesh/MeshService';
import { noteArrival } from './arrivals';
import { useBookPages } from './bookPages';
import { useLibrary } from './library';
import { services } from './services';

const warn = (error: unknown) => console.warn('[loanFiles]', error);
/** A file sent but not on the other phone's list by now goes again. */
export const TRY_AGAIN_MS = 2 * 60_000;
/**
 * How often one file sets out while the two are together. After that it waits for the next meeting:
 * a phone that never says it has a file would otherwise be sent it for as long as it is near.
 */
export const MOST_TRIES = 5;
/** Seen again this long after its last try is a new meeting; sooner, only a gap in the radio. */
const NEW_MEETING_MS = 10 * 60_000;

/** What the lender ticked under Send with the book. All of it starts off. */
export interface LendPick {
  /** The ids of pages they added. */
  pages: string[];
  quotes: NonNullable<LoanExtras['quotes']>;
  words: NonNullable<LoanExtras['words']>;
  /** What earlier readers left, where they said others may see it. */
  earlier: boolean;
}
export const SEND_NOTHING: LendPick = {
  pages: [],
  quotes: [],
  words: [],
  earlier: false,
};

interface LoanFilesState {
  /** Each loan's files, without what is in them. */
  files: Record<string, LoanFileNote[]>;
  /** The file going across now, by loan. */
  going: Record<string, { name: string; percentage: number }>;
  /** How far the other phone said its files are, by loan, in bytes. */
  heard: Record<string, number>;
  /** When each loan's files first moved while the app was open, and how far they were then. */
  began: Record<string, { at: number; moved: number }>;
  /** When both phones knew all of it had arrived, by loan. */
  agreedAt: Record<string, number>;
  load(): Promise<void>;
  reset(): void;
}

const EMPTY = {
  files: {} as LoanFilesState['files'],
  going: {} as LoanFilesState['going'],
  heard: {} as LoanFilesState['heard'],
  began: {} as LoanFilesState['began'],
  agreedAt: {} as LoanFilesState['agreedAt'],
};

export const useLoanFiles = create<LoanFilesState>()(set => ({
  ...EMPTY,
  async load() {
    const files: LoanFilesState['files'] = {};
    for (const file of await listLoanFiles(await services().db))
      (files[file.loanId] ??= []).push(file);
    set({ files });
  },
  reset() {
    forgetSending();
    set(EMPTY);
  },
}));

const loadAll = () => useLoanFiles.getState().load();

// Writing down what goes

const PLACE: Record<LoanFileKind, number> = {
  front: 0,
  spine: 1,
  back: 2,
  inside: 3,
  earlier: 4,
  page: 5,
  left: 5,
};

const pageLabel = ({ page, kind }: Pick<LentPage, 'page' | 'kind'>) =>
  kind === 'photo' ? `${placeName(page)}, a photo` : placeName(page);

const JPEG = /^data:image\/(jpeg|png);base64,/;
const EARLIER = 'What earlier readers left';

/**
 * Writes down what goes with a book, as it is now: a page changed later stays as it was lent. It
 * waits here until the friend accepts.
 */
export async function packLoan(
  loan: Loan,
  pick: LendPick,
  loans: readonly Loan[],
): Promise<void> {
  const db = await services().db;
  for (const file of await filesFor(loan, pick, loans)) await putFile(db, file);
  await loadAll();
}

/** How large what would go with a book is, in bytes, before it is lent. */
export interface LoanWeight {
  /** The copy's sides, in order; empty for a book with no picture here. */
  sides: ('front' | 'spine' | 'back')[];
  copy: number;
  pages: number;
  quotes: number;
  words: number;
  earlier: number;
  all: number;
}

export async function weighLoan(
  bookId: string,
  pick: LendPick,
  loans: readonly Loan[],
): Promise<LoanWeight> {
  const files = await filesFor({ id: '-', bookId }, pick, loans);
  const sum = (some: readonly LoanFile[]) =>
    some.reduce((total, f) => total + f.size, 0);
  const isSide = (f: LoanFile) =>
    f.kind === 'front' || f.kind === 'spine' || f.kind === 'back';
  const lines = (list: readonly unknown[]) =>
    list.length > 0 ? sizeOf(JSON.stringify(list)) : 0;
  return {
    sides: files.filter(isSide).map(f => f.kind as 'front'),
    copy: sum(files.filter(isSide)),
    pages: sum(files.filter(f => f.kind === 'page' && f.label !== EARLIER)),
    quotes: lines(pick.quotes),
    words: lines(pick.words),
    earlier: sum(files.filter(f => f.label === EARLIER)),
    all: sum(files),
  };
}

async function filesFor(
  loan: Pick<Loan, 'id' | 'bookId'>,
  pick: LendPick,
  loans: readonly Loan[],
): Promise<LoanFile[]> {
  const db = await services().db;
  const copy = await getCopy(db, loan.bookId);
  const files: LoanFile[] = [];
  const add = (
    kind: LoanFileKind,
    label: string,
    body: string,
    pageId?: string,
  ) =>
    files.push({
      loanId: loan.id,
      name: fileNameOf(loan.id, kind, pageId),
      way: 'out',
      kind,
      label,
      place: PLACE[kind],
      body,
      done: false,
      size: sizeOf(body),
    });

  const front = copy?.front ?? useLibrary.getState().covers[loan.bookId];
  const sides = (
    [
      ['front', front],
      ['spine', copy?.spine],
      ['back', copy?.back],
    ] as const
  ).filter((side): side is [(typeof side)[0], string] =>
    Boolean(side[1] && JPEG.test(side[1])),
  );
  for (const [kind, image] of sides) add(kind, SIDE_NAMES[kind], image);

  const { quotes, words } = pick;
  if (quotes.length > 0 || words.length > 0 || copy?.condition) {
    const inside: LentInside = {
      condition: copy?.condition ?? null,
      quotes,
      words,
    };
    const label =
      quotes.length > 0 && words.length > 0
        ? 'Quotes and words'
        : quotes.length > 0
        ? 'Quotes'
        : words.length > 0
        ? 'Words'
        : 'Condition';
    add('inside', label, JSON.stringify(inside));
  }

  const pages = await pagesOfBook(db, loan.bookId);
  const chosen = pages.filter(
    p => !p.leftBy && !p.draft && pick.pages.includes(p.id),
  );
  let room = MOST_PAGES;
  for (const page of chosen.slice(0, room)) {
    room -= 1;
    add('page', pageLabel(page), JSON.stringify(lentPage(page)), page.id);
  }
  if (pick.earlier) {
    const readers = passedOn(loans, loan.bookId);
    const nameFor = (l: Loan) => (l.pass?.name ? l.peer.name || null : null);
    const said = readers.flatMap((l): EarlierReader[] => {
      const extras = l.extras ? stillIn(l.extras) : {};
      return Object.values(extras).some(v => v !== undefined)
        ? [{ name: nameFor(l), extras }]
        : [];
    });
    if (said.length > 0)
      add('earlier', EARLIER, JSON.stringify({ readers: said }));
    for (const reader of readers)
      for (const page of pages) {
        if (page.leftBy?.loanId !== reader.id || room === 0) continue;
        room -= 1;
        add(
          'page',
          EARLIER,
          JSON.stringify(lentPage(page, { name: nameFor(reader) })),
          page.id,
        );
      }
  }
  return files;
}

/** Writes down the borrower's own pages that go back with the book, and says how many. */
export async function packLeft(loan: Loan, pageIds: string[]): Promise<number> {
  const db = await services().db;
  const pages = (await pagesOfBook(db, loan.bookId))
    .filter(p => !p.leftBy && !p.draft && pageIds.includes(p.id))
    .slice(0, MOST_PAGES);
  // Only what is ticked now: the app may have been closed halfway through giving back before.
  await dropFiles(db, loan.id, 'out');
  for (const page of pages) {
    const body = JSON.stringify(lentPage(page));
    await putFile(db, {
      loanId: loan.id,
      name: fileNameOf(loan.id, 'left', page.id),
      way: 'out',
      kind: 'left',
      label: pageLabel(page),
      place: PLACE.left,
      body,
      done: false,
      size: sizeOf(body),
    });
  }
  await loadAll();
  return pages.length;
}

/** The loan ended: what the lender sent goes from both phones. */
export async function unpackLoan(loan: Loan): Promise<void> {
  await dropFiles(
    await services().db,
    loan.id,
    loan.role === 'lender' ? 'out' : 'in',
  );
  await loadAll();
}

// Sending

/** Friends in range now. Files wait for one: a message can be kept by the SDK, but not a photo. */
const near = new Set<string>();
interface Going {
  /** Empty until the SDK has answered with it. */
  fileId: string;
  loanId: string;
  name: string;
  at: number;
}
const going = new Map<string, Going>();
/** When a file last went out whole. */
const sentAt = new Map<string, number>();
/** How often each file has set out since the two met, and when last. */
const tries = new Map<string, { peer: string; count: number; at: number }>();
const looking = new Set<string>();
const lookAgain = new Set<string>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function forgetSending(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  for (const memory of [near, going, sentAt, tries, looking, lookAgain, timers])
    memory.clear();
}

function showGoing(
  loanId: string,
  now: { name: string; percentage: number } | null,
) {
  useLoanFiles.setState(state => {
    const others = { ...state.going };
    delete others[loanId];
    return { going: now ? { ...others, [loanId]: now } : others };
  });
}

/** Sends the next file this friend hasn't got, unless one is on its way to them. */
export async function sendNext(peer: string): Promise<void> {
  if (looking.has(peer)) {
    lookAgain.add(peer);
    return;
  }
  looking.add(peer);
  try {
    do {
      lookAgain.delete(peer);
      await sendOne(peer);
    } while (lookAgain.has(peer));
  } finally {
    looking.delete(peer);
  }
}

async function sendOne(peer: string): Promise<void> {
  const now = Date.now();
  const busy = going.get(peer);
  if (!near.has(peer) || (busy && now - busy.at < TRY_AGAIN_MS)) return;
  const db = await services().db;
  const { files } = useLoanFiles.getState();
  let waits = false;
  for (const loan of await loansWithPeer(db, peer)) {
    if (!sendsFiles(loan)) continue;
    for (const file of files[loan.id] ?? []) {
      if (file.way !== 'out' || file.done) continue;
      const tried = tries.get(file.name)?.count ?? 0;
      if (tried >= MOST_TRIES) continue;
      if (now - (sentAt.get(file.name) ?? -Infinity) < TRY_AGAIN_MS) {
        waits = true;
        continue;
      }
      const body = await fileBody(db, loan.id, file.name);
      if (!body) continue;
      const mine: Going = {
        fileId: '',
        loanId: loan.id,
        name: file.name,
        at: now,
      };
      tries.set(file.name, { peer, count: tried + 1, at: now });
      going.set(peer, mine);
      showGoing(loan.id, { name: file.name, percentage: 0 });
      try {
        mine.fileId = await services().mesh.sendFile(
          peer,
          toBytes(body),
          file.name,
        );
      } catch (error) {
        stopped(peer, mine);
        // Nothing else would start it again while the two stay together.
        again(peer);
        throw error;
      }
      again(peer);
      return;
    }
  }
  if (waits) again(peer);
}

/** Looks again later: a file may have been lost after the SDK had handed it over. */
function again(peer: string): void {
  clearTimeout(timers.get(peer));
  const timer = setTimeout(() => {
    timers.delete(peer);
    sendNext(peer).catch(warn);
  }, TRY_AGAIN_MS + 1000);
  // Under Jest a timer would hold the run open.
  (timer as { unref?: () => void }).unref?.();
  timers.set(peer, timer);
}

function stopped(peer: string, file: Going): void {
  if (going.get(peer) === file) going.delete(peer);
  if (useLoanFiles.getState().going[file.loanId]?.name === file.name)
    showGoing(file.loanId, null);
}

/** Sync started again: it has forgotten what was on its way, which goes again from the start. */
function forgetGoing(): void {
  for (const [peer, file] of [...going]) {
    tries.delete(file.name);
    stopped(peer, file);
  }
  near.clear();
}

/** What the other phone says it has saved. True when that was the last of it. */
export async function heardHave(
  loan: Loan,
  have: readonly string[],
): Promise<boolean> {
  const open = (useLoanFiles.getState().files[loan.id] ?? []).filter(
    f => f.way === 'out' && !f.done && have.includes(f.name),
  );
  if (open.length === 0) return false;
  const db = await services().db;
  for (const { name } of open) await fileArrived(db, loan.id, name);
  await loadAll();
  return comingFor(loan.id)?.all === true;
}

/** What this phone is sending for a loan, for its next signal. */
export const comingFor = (loanId: string): Coming | null =>
  comingOf(useLoanFiles.getState().files[loanId] ?? []);

/** How far a loan's files have come, now. */
export function transferNow(loan: Loan): Transfer | null {
  const { files, going: now, heard } = useLoanFiles.getState();
  return transferOf(
    loan,
    files[loan.id] ?? [],
    now[loan.id],
    heard[loan.id] ?? 0,
  );
}

/** The same, kept up to date, with how fast it goes. */
export function useTransfer(
  loan: Loan | null,
): (Transfer & { speed: number }) | null {
  const id = loan?.id ?? '';
  const files = useLoanFiles(state => state.files[id]);
  const now = useLoanFiles(state => state.going[id]);
  const heard = useLoanFiles(state => state.heard[id] ?? 0);
  const began = useLoanFiles(state => state.began[id]);
  const transfer = loan && transferOf(loan, files ?? [], now, heard);
  if (!transfer) return null;
  return {
    ...transfer,
    speed: began
      ? speedOf(transfer.moved - began.moved, Date.now() - began.at)
      : speedOf(0, 0),
  };
}

/** The first sign that a loan's files move sets its clock; apart, the clock stops. */
export function noteMoving(loan: Loan): void {
  if (useLoanFiles.getState().began[loan.id]) return;
  const moved = transferNow(loan)?.moved ?? 0;
  useLoanFiles.setState(state => ({
    began: { ...state.began, [loan.id]: { at: Date.now(), moved } },
  }));
}
function stopClocks(loanIds: readonly string[]): void {
  useLoanFiles.setState(state => {
    const began = { ...state.began };
    for (const id of loanIds) delete began[id];
    return { began };
  });
}

/** The other phone says how far its files are. */
export function heardMoving(loan: Loan, bytes: number): void {
  noteMoving(loan);
  useLoanFiles.setState(state => ({
    heard: { ...state.heard, [loan.id]: bytes },
  }));
}

/** Both phones know that all of it arrived. */
export function noteAgreed(loan: Loan): void {
  if (useLoanFiles.getState().agreedAt[loan.id]) return;
  if (!transferNow(loan)?.agreed) return;
  useLoanFiles.setState(state => ({
    agreedAt: { ...state.agreedAt, [loan.id]: Date.now() },
  }));
}

/** The files of a loan this phone has saved, for its next signal. */
export const haveOf = (loanId: string): string[] =>
  (useLoanFiles.getState().files[loanId] ?? [])
    .filter(f => f.way === 'in')
    .map(f => f.name);

// Receiving

/** Puts the lender's cover on the book they lent, over one looked up before it came (1.2). */
async function wearLentCover(bookId: string, image: string): Promise<void> {
  const { books, refresh } = useLibrary.getState();
  // Lent before 1.2, it may be the reader's own book: that one keeps its cover.
  if (!books.find(b => b.id === bookId)?.borrowed)
    return keepCover(bookId, image);
  await putLentCover(await services().db, bookId, image);
  await refresh();
}

/** Keeps a cover for a lent book that has none yet. */
export async function keepCover(bookId: string, image: string): Promise<void> {
  if (useLibrary.getState().covers[bookId]) return;
  await putCover(await services().db, bookId, image);
  await useLibrary.getState().refresh();
}

/** The loan a file belongs to, if it came from the friend the loan is with and is one it takes. */
export async function loanOfFile(
  sender: string,
  fileName: string,
): Promise<{ loan: Loan; kind: LoanFileKind } | null> {
  const file = readFileName(fileName);
  const loan = file && (await getLoan(await services().db, file.loanId));
  return loan && loan.peer.address === sender && takesFile(loan, file.kind)
    ? { loan, kind: file.kind }
    : null;
}

/** Keeps a file that arrived. Answers with its loan, whose lender or borrower should now hear so. */
export async function receiveFile(
  sender: string,
  fileName: string,
  base64: string,
): Promise<Loan | null> {
  near.add(sender);
  const found = await loanOfFile(sender, fileName);
  if (!found) return null;
  const { loan, kind } = found;
  const db = await services().db;
  const before = useLoanFiles.getState().files[loan.id] ?? [];
  // Sent twice, because the answer to the first was lost.
  if (before.some(f => f.name === fileName)) return loan;
  if (before.filter(f => f.way === 'in').length >= MOST_FILES) return null;
  const body = fromBytes(kind, base64);
  // A page that came back waits here, out of the book, until the owner says yes.
  const asks = kind === 'left' && readLentPage(body) !== null;
  await putFile(db, {
    loanId: loan.id,
    name: fileName,
    way: 'in',
    kind,
    label: '',
    place: PLACE[kind],
    body: kind === 'left' && !asks ? '' : body,
    done: !asks,
    size: sizeOf(body),
  });
  await loadAll();
  if (kind === 'page' || asks) noteArrival();
  if (kind === 'front' && body) await wearLentCover(loan.bookId, body);
  return loan;
}

/** A page that came back and waits for the owner's yes, by its file's name. */
export interface WaitingPage {
  name: string;
  page: OwnPage;
}

/** The pages of a loan that wait for the owner's yes, in the book's order. */
export async function waitingPagesOf(loan: Loan): Promise<WaitingPage[]> {
  const files = await filesIn(await services().db, loan.id);
  return waitingPages(files)
    .flatMap(file => {
      const page = pageCameBack(loan, file, Date.now());
      return page ? [{ name: file.name, page }] : [];
    })
    .sort((a, b) => a.page.page - b.page.page);
}

/**
 * The owner's answer: the pages kept go into the book, the others go from this phone. Only these:
 * one that came in since was never shown, so it still waits.
 */
export async function answerPages(
  loan: Loan,
  shown: readonly WaitingPage[],
  keep: ReadonlySet<string>,
): Promise<void> {
  const db = await services().db;
  for (const { name, page } of shown) {
    // In the book first: closed halfway, it asks again and lands on itself.
    if (keep.has(name)) await putPage(db, page);
    await fileDecided(db, loan.id, name);
  }
  await loadAll();
  const pages = useBookPages.getState();
  await pages.load(loan.bookId);
  await pages.loadStuck();
}

/** What was read of a loan's files, for as long as they stay the same: a tap finds the book ready. */
const readBefore = new WeakMap<LoanFileNote[], LentCopy>();
const keptCopy = (loanId: string | null): LentCopy | null => {
  const files = loanId && useLoanFiles.getState().files[loanId];
  return (files && readBefore.get(files)) || null;
};

/** What is in the lent book on the borrower's phone. */
export async function lentCopyOf(loanId: string): Promise<LentCopy> {
  const before = keptCopy(loanId);
  if (before) return before;
  const notes = useLoanFiles.getState().files[loanId];
  const files = await filesIn(await services().db, loanId);
  const one = (kind: LoanFileKind) =>
    files.find(f => f.kind === kind)?.body || null;
  const inside = one('inside');
  const earlier = one('earlier');
  const copy: LentCopy = {
    front: one('front'),
    spine: one('spine'),
    back: one('back'),
    ...((inside && readInside(inside)) || {
      condition: null,
      quotes: [],
      words: [],
    }),
    earlier: earlier ? readEarlier(earlier) : [],
    pages: files.flatMap(f =>
      f.kind === 'page' ? readLentPage(f.body) ?? [] : [],
    ),
  };
  if (notes) readBefore.set(notes, copy);
  return copy;
}

/** The lent book, read when it is shown and again as more of it arrives. Null until then. */
export function useLentCopy(loanId: string | null): LentCopy | null {
  const files = useLoanFiles(state => (loanId ? state.files[loanId] : null));
  const [copy, setCopy] = useState<LentCopy | null>(() => keptCopy(loanId));
  useEffect(() => {
    let live = true;
    if (!loanId) setCopy(null);
    else
      lentCopyOf(loanId)
        .then(read => {
          if (live) setCopy(read);
        })
        .catch(warn);
    return () => {
      live = false;
    };
  }, [loanId, files]);
  return copy;
}

/** Call once for each mesh, before it starts. `received` runs once a file of a loan is saved. */
export function attachLoanFiles(
  mesh: MeshService,
  received: (loan: Loan) => Promise<void>,
  /** This phone's files are this far, now and then: for the other phone's bar. */
  moving: (loanId: string) => void,
): void {
  const mineOf = (peer: string, fileId: string) => {
    const file = going.get(peer);
    return file && (file.fileId === '' || file.fileId === fileId) ? file : null;
  };
  mesh.on('identity_ready', forgetGoing);
  mesh.on('neighbor_seen', ({ address }) => {
    near.add(address);
    const now = Date.now();
    for (const [name, { peer, at }] of tries)
      if (peer === address && now - at >= NEW_MEETING_MS) tries.delete(name);
    sendNext(address).catch(warn);
  });
  mesh.on('neighbor_lost', ({ address }) => {
    near.delete(address);
    services()
      .db.then(db => loansWithPeer(db, address))
      .then(loans => stopClocks(loans.map(l => l.id)))
      .catch(warn);
  });
  mesh.on('file_progress', ({ fileId, percentage }) => {
    for (const file of going.values())
      if (file.fileId === fileId) {
        file.at = Date.now();
        const before =
          useLoanFiles.getState().going[file.loanId]?.percentage ?? 0;
        showGoing(file.loanId, { name: file.name, percentage });
        if (tellAt(before) !== tellAt(percentage) || before === 0)
          moving(file.loanId);
      }
  });
  mesh.on('file_sent', ({ fileId, recipient }) => {
    const file = mineOf(recipient, fileId);
    if (!file) return;
    sentAt.set(file.name, Date.now());
    stopped(recipient, file);
    sendNext(recipient).catch(warn);
  });
  mesh.on('file_send_failed', ({ fileId, recipient }) => {
    const file = mineOf(recipient, fileId);
    if (!file) return;
    stopped(recipient, file);
    // Not at once: it would fail the same way.
    again(recipient);
  });
  mesh.on('file_resend', ({ recipient, fileName }) => {
    const file = going.get(recipient);
    if (file?.name === fileName) stopped(recipient, file);
    sentAt.delete(fileName);
    sendNext(recipient).catch(warn);
  });
  mesh.on('file_received', ({ sender, fileName, base64 }) => {
    receiveFile(sender, fileName, base64)
      .then(loan => (loan ? received(loan) : undefined))
      .catch(warn);
  });
}

/** How often a file's own way across is told to the other phone: each fifth of it. */
const tellAt = (percentage: number) => Math.floor(percentage / 20);

/** Someone just heard from is in range. */
export function heardFrom(peer: string): void {
  near.add(peer);
}
