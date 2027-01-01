// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState } from 'react-native';
import { ulid } from 'ulid';
import { create } from 'zustand';

import { MAX_CIRCLE_MEMBERS } from '../config';
import {
  bookLookup,
  toLookupError,
  watchConnection,
} from '../data/bookLookup';
import { listCircleCovers, putCircleCover } from '../data/circleCovers';
import { addPendingInvite } from '../data/invites';
import {
  META_COLLECTION,
  NOW_COLLECTION,
  PROFILE_COLLECTION,
  CIRCLE_DOC,
  PALETTE_KEY,
  fromJsonValue,
  hiddenKey,
  memberDocName,
  toJsonValue,
} from '../domain/docs';
import {
  BOOKS_COLLECTION,
  BOOK_SIZES_COLLECTION,
  MAIN_BOOK,
  circleBooksFromDoc,
  nextAddedAt,
  editedBookMeta,
  highestLoggedPage,
  readingOf,
} from '../domain/circleBooks';
import type {
  CircleBook,
  MemberReading,
  StoredCircleBook,
} from '../domain/circleBooks';
import { DEFAULT_WORDS_PER_PAGE } from '../domain/library';
import type { BindingName } from '../domain/bindings';
import type { BookSuggestion } from '../domain/bookSuggestions';
import { resolveBinding } from '../domain/bindings';
import {
  BACKGROUND_KEY,
  backgroundFromValue,
  backgroundValue,
} from '../domain/circleBackground';
import {
  DEFAULT_PLACE,
  PLACE_KEY,
  isDefaultPlace,
  placeFromValue,
  placeValue,
} from '../domain/paintingPlace';
import type { PaintingPlace } from '../domain/paintingPlace';
import type {
  Contribution,
  ReceivedContribution,
} from '../domain/contributions';
import type { PrintedSize } from '../domain/editionFacts';
import { toIsbn13 } from '../domain/isbn';
import { listShared, putShared } from '../data/circleShared';
import { asNumber, collection, isObject, unwrap } from '../domain/docJson';
import { memberLogFromDoc } from '../domain/memberDoc';
import type { MemberLog } from '../domain/stats';
import type { BookMeta } from '../domain/types';
import { validateCircleBook } from '../domain/validate';
import type { CircleBookError, CircleBookInput } from '../domain/validate';
import { MeshError } from '../mesh/MeshError';
import type { Role } from '../mesh/MeshService';
import { requireAdmin } from './admin';
import { giveBookSizes, librarySize, writeBookSize } from './bookSizes';
import { coversAllowed } from '../domain/look';
import { circleBookKey, pickCircleCover } from '../domain/circleCoverPick';
import {
  attachMeshCovers,
  coverKeyFor,
  meshCoverFailed,
  ownCoverOf,
  readCoverHolds,
  satisfies,
  syncMeshCovers,
} from './circleCoverSync';
import { useAppearance } from './appearance';
import { meshReady, useIdentity } from './identity';
import { forgetCircleHere, useCircles } from './circles';
import type { ProfileLook } from '../domain/profile';
import { docToCard } from '../domain/shareCard';
import type { ShareCard } from '../domain/shareCard';
import { localDate } from '../domain/week';
import { attachCirclePhotos } from './circlePhotos';
import { coveredBooks, readSuggestions } from './suggestedBooks';
import { sharedInCircle, tidyOnOpen, writeShared } from './sharedItems';
import { services } from './services';
import { deviceTimeZone } from './stats';
import { timesAway, untilActive } from './backgroundWork';
import {
  coversIdle,
  dressBindings,
  onCoverSweep,
  pagesNeeded,
  useLibrary,
} from './library';
import { coverPaused } from '../domain/coverStatus';
import type { LookupFailure } from '../domain/lookupErrorText';

export interface Member {
  address: string;
  name: string | null;
  /** One line About, '' when none or not synced yet. */
  about: string;
  look: ProfileLook;
  card?: ShareCard;
  role: Role;
  hidden: boolean;
  updatedAt: number | null;
}

interface CircleState {
  circleId: string | null;
  name: string | null;
  /** Every book the circle is reading: the main book first, then the others oldest first. */
  books: CircleBook[];
  /** Books waiting for an admin (F18), and your own declined ones, oldest first. */
  suggestions: BookSuggestion[];
  /** The book the circle page shows; its leaderboard and schedule follow it. */
  bookId: string | null;
  /** The chosen book's details, or null until the circle has loaded. */
  book: BookMeta | null;
  /**
   * The chosen book's cloth binding, or the circle's own when it has no book; null until the
   * circle has loaded.
   */
  binding: BindingName | null;
  /** The bundled painting the circle wears, by number (0.11.0); null for none. */
  background: number | null;
  /** Where the painting sits in each view (0.11.1); centred until the admin moves it. */
  backgroundPlace: PaintingPlace;
  /**
   * What members shared with the circle (0.11.0): quotes, thoughts and cover ids, kept on this
   * phone as they arrive, oldest first.
   */
  shared: ReceivedContribution[];
  members: Member[];
  /** Which of the circle's books each member reads, by address, from their synced logs. */
  reading: Record<string, MemberReading>;
  myRole: Role | null;
  isLastAdmin: boolean;
  /** People whose invite has not reached their phone yet. */
  undelivered: string[];
  /** Covers of the circle's books on this phone, by circle book id, as `data:` URIs. */
  covers: Record<string, string>;
  /** Books with no cover yet for what they're found by, which `fetchCovers` can get. */
  coversWanted: string[];
  /** Part of this circle has grown past the SDK's size cap and no longer syncs (2026-12-05). */
  tooBig: boolean;
  load(circleId: string | null): Promise<void>;
  selectBook(bookId: string): void;
  /** Admins only: adds a book for the circle to read. */
  addBook(
    input: CircleBookInput,
  ): Promise<
    { ok: true; id: string } | { ok: false; errors: CircleBookError[] }
  >;
  /**
   * Admins only: edits one of the circle's books. Its logs, words per page and when it was added
   * stay, and it can't get shorter than the furthest page anyone has logged.
   */
  editBook(
    bookId: string,
    input: CircleBookInput,
  ): Promise<{ ok: true } | { ok: false; errors: CircleBookError[] }>;
  /**
   * Gets the open circle's wanted covers (`fetchCircleCovers`), then shows them. Returns false
   * when Open Library was needed and couldn't be reached.
   */
  fetchCovers(): Promise<boolean>;
  /** Invites `peer` to the open circle, or to `circleId` (0.12.0: from Scan a code in People). */
  invite(peer: string, circleId?: string): Promise<void>;
  setRole(peer: string, role: Role): Promise<void>;
  removeMember(peer: string): Promise<void>;
  setHidden(peer: string, hidden: boolean): Promise<void>;
  leave(): Promise<boolean>;
  /** Admins only: the bundled painting the circle wears, or null for none (0.11.0). */
  setBackground(id: number | null): Promise<void>;
  /** Admins only: where the painting sits in each view (0.11.1). */
  setBackgroundPlace(place: PaintingPlace): Promise<void>;
  /**
   * Gives the circle quotes, thoughts or a cover id (0.11.0), in your own member doc. Each key
   * is written once; the circle keeps what you give, even if you leave.
   */
  share(items: { key: string; item: Contribution }[]): Promise<void>;
}

const EMPTY = {
  circleId: null,
  name: null,
  books: [] as CircleBook[],
  suggestions: [] as BookSuggestion[],
  bookId: null,
  book: null,
  binding: null,
  background: null as number | null,
  backgroundPlace: DEFAULT_PLACE,
  shared: [] as ReceivedContribution[],
  members: [],
  reading: {} as Record<string, MemberReading>,
  myRole: null,
  isLastAdmin: false,
  undelivered: [] as string[],
  covers: {} as Record<string, string>,
  coversWanted: [] as string[],
  tooBig: false,
};

/** Circles with a doc past the SDK's size cap this launch. */
const stoppedCircles = new Set<string>();

/**
 * Circle covers Open Library had none for, as `circle/book/key`, and when: like library books,
 * each waits a day before it is looked for again (user's decision 2026-12-16). An unreachable
 * Open Library marks nothing: those are tried again at every sweep.
 */
const triedCovers = new Map<string, number>();

/**
 * Failures every later book would meet too: the circle run stops and waits for the next. A book
 * too slow or whose cover failed goes on to the next (2026-12-16).
 */
const ENDS_CIRCLE_RUN: ReadonlySet<LookupFailure> = new Set<LookupFailure>([
  'busy',
  'offline',
]);

async function loadMember(
  circle: string,
  address: string,
  role: Role,
): Promise<Member> {
  const { mesh } = services();
  const docName = memberDocName(address);
  const [doc, hidden] = await Promise.all([
    mesh.docJson(circle, docName).catch(() => null),
    mesh
      .mapGet(circle, CIRCLE_DOC, META_COLLECTION, hiddenKey(address))
      .catch(() => null),
  ]);
  const card = docToCard(doc);
  const profile = collection(doc, PROFILE_COLLECTION);
  const rawName = isObject(profile) ? unwrap(profile.name) : null;
  const now = collection(doc, NOW_COLLECTION);
  const updatedAt = isObject(now) ? asNumber(now.updatedAt) : null;
  return {
    address,
    role,
    name: typeof rawName === 'string' ? rawName : null,
    about: card.about ?? '',
    look: { symbol: card.symbol, colour: card.colour },
    card,
    updatedAt,
    hidden: hidden?.kind === 'bool' ? hidden.value : false,
  };
}

/** One load at a time. A request during a load waits for it and triggers one more pass. */
let inFlight: Promise<void> | null = null;
let dirty = false;

export const useCircle = create<CircleState>()((set, get) => ({
  ...EMPTY,

  async load(circleId) {
    if (circleId === null) {
      set(EMPTY);
      return;
    }
    set(state =>
      state.circleId === circleId ? state : { ...EMPTY, circleId },
    );
    if (inFlight) {
      dirty = true;
      return inFlight;
    }
    const run = async () => {
      do {
        dirty = false;
        const target = get().circleId;
        if (target === null) break;
        const { mesh } = services();
        const [info, roles, roomDoc] = await Promise.all([
          mesh.circleInfo(target),
          mesh.roles(target),
          mesh.docJson(target, CIRCLE_DOC).catch(() => null),
        ]);
        const books = circleBooksFromDoc(roomDoc);
        const addresses = info?.members ?? Object.keys(roles);
        const members = await Promise.all(
          addresses.map(a => loadMember(target, a, roles[a] ?? 'member')),
        );
        const reading = await readingOfMembers(target, books, addresses);
        const me = mesh.address();
        const suggestions = (await readSuggestions(target)).suggestions.filter(
          s => s.state === 'waiting' || s.by === me,
        );
        const myRole = me && roles[me] ? roles[me] : null;
        const admins = members.filter(m => m.role === 'admin').length;
        // Shared items from every member doc, members who left included (2026-12-05): a giver
        // who leaves takes nothing back, and a later joiner still gets what they gave.
        const arrived = await sharedInCircle(target, addresses);
        const database = await services().db;
        await putShared(database, target, arrived);
        const shared = await listShared(database, target);
        if (get().circleId === target) {
          const chosen =
            books.find(b => b.id === get().bookId) ?? books[0] ?? null;
          const { covers, coversWanted } = await loadCovers(
            target,
            [...books, ...suggestions],
            shared,
          );
          const meta = collection(roomDoc, META_COLLECTION);
          const background = isObject(meta)
            ? backgroundFromValue(unwrap(meta[BACKGROUND_KEY]))
            : null;
          const backgroundPlace = isObject(meta)
            ? placeFromValue(unwrap(meta[PLACE_KEY]))
            : DEFAULT_PLACE;
          const palette = isObject(meta) ? unwrap(meta[PALETTE_KEY]) : null;
          set({
            shared,
            background,
            backgroundPlace,
            name: info?.name ?? null,
            books,
            suggestions,
            bookId: chosen?.id ?? null,
            book: chosen?.book ?? null,
            // A circle with no book wears its admin's binding, or its name's own.
            binding:
              chosen?.binding ?? resolveBinding(palette, info?.name ?? target),
            members,
            reading,
            myRole,
            isLastAdmin: myRole === 'admin' && admins === 1,
            covers,
            coversWanted,
            tooBig: stoppedCircles.has(target),
          });
        }
      } while (dirty);
      const opened = get().circleId;
      // Not while the mesh is closed: it is tried again the next time the circle loads.
      if (opened) {
        tidyOnOpen(opened).catch(() => {});
        if (get().myRole === 'admin') giveBookSizes(opened).catch(() => {});
      }
      // Covers come on their own (2026-12-05): from this phone's own copy, or, unless Internet
      // is Never, from Open Library.
      if (get().coversWanted.length > 0)
        get()
          .fetchCovers()
          .catch(error => console.warn('[circle] covers', error));
    };
    inFlight = run().finally(() => {
      inFlight = null;
    });
    return inFlight;
  },

  selectBook(bookId) {
    const chosen = get().books.find(b => b.id === bookId);
    if (!chosen) return;
    set({ bookId, book: chosen.book, binding: chosen.binding });
  },

  async addBook(input) {
    const errors = validateCircleBook(input, pagesNeeded(input.libraryBookId));
    if (errors.length > 0) return { ok: false, errors };
    await meshReady();
    const circle = get().circleId;
    if (!circle) throw new MeshError('UNKNOWN', 'No circle is open');
    const made = await addCircleBook(circle, input);
    if (!made.ok) return made;
    const { id } = made;
    await get().load(circle);
    get().selectBook(id);
    const added = get().books.find(b => b.id === id);
    // A book from your shelf is linked at once (1.1). It joins Reading now only once the circle has
    // started it. The circle has the book by now, so a failed link is no reason to add it twice.
    if (input.libraryBookId && added) {
      const started =
        input.startDate <= localDate(Date.now(), deviceTimeZone());
      await useLibrary
        .getState()
        .readCircleBook(circle, added, input.libraryBookId, {
          move: started && !input.keepPile,
        })
        .catch(error => console.warn('[circle] shelf book', error));
    }
    return { ok: true, id };
  },

  async editBook(bookId, input) {
    const circle = get().circleId;
    const before = get().books.find(b => b.id === bookId);
    if (!circle || !before) throw new MeshError('UNKNOWN', 'No such book');
    const highest = await highestPageOf(circle, bookId, get().members);
    const errors = validateCircleBook(input, highest);
    if (errors.length > 0) return { ok: false, errors };
    await meshReady();
    await requireAdmin(circle);
    const { mesh } = services();
    const isbn = input.isbn ? toIsbn13(input.isbn) ?? undefined : undefined;
    const book = editedBookMeta(before.book, { ...input, isbn });
    if (bookId === MAIN_BOOK) {
      // The main book stays where 0.8 phones read it.
      await mesh.mapSet(
        circle,
        CIRCLE_DOC,
        META_COLLECTION,
        'book',
        toJsonValue(book),
      );
      if (input.binding) {
        await mesh.mapSet(circle, CIRCLE_DOC, META_COLLECTION, PALETTE_KEY, {
          kind: 'text',
          value: input.binding,
        });
      }
    } else {
      // Keep whatever else the stored book holds, from this version or a newer one.
      const stored = fromJsonValue<StoredCircleBook>(
        await mesh
          .mapGet(circle, CIRCLE_DOC, BOOKS_COLLECTION, bookId)
          .catch(() => null),
      ) ?? { book: before.book, addedAt: before.addedAt };
      const next: StoredCircleBook = {
        ...stored,
        book,
        binding: input.binding ?? stored.binding,
        addedAt: stored.addedAt ?? before.addedAt,
      };
      if (!next.binding) delete next.binding;
      await mesh.mapSet(
        circle,
        CIRCLE_DOC,
        BOOKS_COLLECTION,
        bookId,
        toJsonValue(next),
      );
    }
    // Another edition is another size.
    if (before.size && before.book.isbn !== book.isbn)
      await mesh.mapDelete(circle, CIRCLE_DOC, BOOK_SIZES_COLLECTION, bookId);
    mesh.flush(circle, CIRCLE_DOC, true);
    await get().load(circle);
    return { ok: true };
  },

  async fetchCovers() {
    const circle = get().circleId;
    if (!circle) return true;
    const result = await fetchCircleCovers(circle);
    await syncMeshCovers(circle);
    await dressBindings().catch(error => console.warn('[covers]', error));
    if (get().circleId === circle) {
      const covers = await loadCovers(
        circle,
        [...get().books, ...get().suggestions],
        get().shared,
      );
      if (get().circleId === circle) set(covers);
    }
    return result.reached;
  },

  async invite(peer, circleId) {
    await meshReady();
    const circle = circleId ?? get().circleId;
    if (!circle) return;
    await requireAdmin(circle);
    const { mesh, db } = services();
    const info = await mesh.circleInfo(circle);
    if (info && info.members.length >= MAX_CIRCLE_MEMBERS) {
      throw new MeshError(
        'CIRCLE_FULL',
        `Circles hold at most ${MAX_CIRCLE_MEMBERS} members`,
      );
    }
    set(state => ({ undelivered: state.undelivered.filter(a => a !== peer) }));
    await addPendingInvite(await db, peer, circle, Date.now());
    const open = circle === get().circleId;
    await mesh.connectTo(
      peer,
      open
        ? myDisplayName(get().members)
        : useIdentity.getState().name ?? '',
      info?.name ?? (open ? get().name : null) ?? '',
    );
  },

  async setRole(peer, role) {
    await meshReady();
    const circle = get().circleId;
    if (!circle) return;
    await requireAdmin(circle);
    await services().mesh.setRole(circle, peer, role);
    await get().load(circle);
  },

  async removeMember(peer) {
    await meshReady();
    const circle = get().circleId;
    if (!circle) return;
    await requireAdmin(circle);
    await services().mesh.remove(circle, peer);
    await get().load(circle);
  },

  async share(items) {
    const circle = get().circleId;
    if (circle) await shareWithCircle(circle, items);
  },

  async setBackground(id) {
    await meshReady();
    const circle = get().circleId;
    if (!circle) return;
    await requireAdmin(circle);
    const { mesh } = services();
    if (id === null)
      await mesh.mapDelete(circle, CIRCLE_DOC, META_COLLECTION, BACKGROUND_KEY);
    else
      await mesh.mapSet(
        circle,
        CIRCLE_DOC,
        META_COLLECTION,
        BACKGROUND_KEY,
        backgroundValue(id),
      );
    // A new painting starts centred in every view.
    if (!isDefaultPlace(get().backgroundPlace))
      await mesh.mapDelete(circle, CIRCLE_DOC, META_COLLECTION, PLACE_KEY);
    mesh.flush(circle, CIRCLE_DOC, true);
    await get().load(circle);
    await useCircles.getState().refresh();
  },

  async setBackgroundPlace(place) {
    await meshReady();
    const circle = get().circleId;
    if (!circle) return;
    await requireAdmin(circle);
    const { mesh } = services();
    if (isDefaultPlace(place))
      await mesh.mapDelete(circle, CIRCLE_DOC, META_COLLECTION, PLACE_KEY);
    else
      await mesh.mapSet(
        circle,
        CIRCLE_DOC,
        META_COLLECTION,
        PLACE_KEY,
        placeValue(place),
      );
    mesh.flush(circle, CIRCLE_DOC, true);
    set({ backgroundPlace: place });
    await useCircles.getState().refresh();
  },

  async setHidden(peer, hidden) {
    await meshReady();
    const circle = get().circleId;
    if (!circle) return;
    await requireAdmin(circle);
    const { mesh } = services();
    await mesh.mapSet(circle, CIRCLE_DOC, META_COLLECTION, hiddenKey(peer), {
      kind: 'bool',
      value: hidden,
    });
    mesh.flush(circle, CIRCLE_DOC, true);
    await get().load(circle);
  },

  async leave() {
    await meshReady();
    const circle = get().circleId;
    if (!circle || get().isLastAdmin) return false;
    await services().mesh.leave(circle);
    await forgetCircleHere(circle);
    set(EMPTY);
    return true;
  },
}));

/**
 * The covers this phone holds for a circle's books. A cover kept for an ISBN the book no longer
 * has is dropped, and the book wants a new one.
 */
/**
 * Gives a circle quotes, thoughts or a cover id (0.11.0), from anywhere (the book view shares
 * into a circle that isn't open). Written to your own documents; the open circle reloads.
 */
export async function shareWithCircle(
  circle: string,
  items: { key: string; item: Contribution }[],
): Promise<void> {
  if (items.length === 0) return;
  await meshReady();
  await writeShared(circle, items);
  if (useCircle.getState().circleId === circle)
    await useCircle.getState().load(circle);
}

/**
 * Gets the covers a circle's books lack on this phone (2026-12-05), for any circle, open or not:
 * this phone's own library cover first, with no request; then, unless Internet is Never and only
 * online, Open Library by a shared cover id, the ISBN, or title and author. `reached` is false when
 * Open Library was needed and couldn't be reached for some book; the rest wait for the next try.
 * `stopped` when it was busy or the phone offline: every other circle would meet the same.
 */
export async function fetchCircleCovers(
  circle: string,
): Promise<{ fetched: number; reached: boolean; stopped?: true }> {
  const database = await services().db;
  const books = await coveredBooks(circle);
  const shared = await listShared(database, circle);
  const stored = await listCircleCovers(database, circle);
  const { holds, admins } = await readCoverHolds(circle);
  const allowed = coversAllowed(useAppearance.getState().internet);
  const lookup = bookLookup();
  let online: boolean | null = null;
  let fetched = 0;
  /** Some book's lookup failed; the run went on to the next. */
  let unreached = false;
  for (const { id, book } of books) {
    const own = ownCoverOf(circle, id);
    let want = coverKeyFor(
      id,
      book,
      shared,
      own !== null,
      pickCircleCover(holds, id, admins, circleBookKey(book)),
    );
    if (satisfies(stored[id], want)) continue;
    if (want.startsWith('mesh:')) {
      // It comes from a member; Open Library fills in only when none could hand it over, and
      // only for a book showing no cover at all.
      if (!meshCoverFailed(circle, id) || stored[id]) continue;
      want = coverKeyFor(id, book, shared, own !== null);
    }
    if (want === 'mine' && own) {
      await putCircleCover(database, circle, id, { isbn: want, image: own });
      fetched++;
      continue;
    }
    const tried = `${circle}/${id}/${want}`;
    if (!allowed || coverPaused(triedCovers.get(tried), Date.now())) continue;
    online ??= await lookup.online().catch(() => false);
    if (!online) return { fetched, reached: false, stopped: true };
    // iOS stops the app off screen: wait rather than fail (2026-12-16).
    await untilActive();
    const away = timesAway();
    let image: string | null;
    try {
      // A cover id's image that fails to download throws, and is tried again: only one Open
      // Library has no image for waits a day (2026-12-16).
      image = want.startsWith('cover:')
        ? await lookup.cover(Number(want.slice(6)))
        : await lookup.coverFor(
            {
              isbn: book.isbn ?? null,
              title: book.title,
              author: book.author,
            },
            { background: true },
          );
    } catch (error) {
      // Unreachable: nothing is marked. Busy or no network stops the run; anything else (too
      // slow, a cover that failed) goes on to the next book (2026-12-16).
      console.warn('[circle] covers', error);
      if (timesAway() !== away) return { fetched, reached: false };
      if (ENDS_CIRCLE_RUN.has(toLookupError(error).kind))
        return { fetched, reached: false, stopped: true };
      unreached = true;
      continue;
    }
    if (!image) {
      triedCovers.set(tried, Date.now());
      continue;
    }
    await putCircleCover(database, circle, id, { isbn: want, image });
    fetched++;
  }
  return { fetched, reached: !unreached };
}

async function loadCovers(
  circle: string,
  books: { id: string; book: BookMeta }[],
  shared: ReceivedContribution[] = [],
): Promise<{ covers: Record<string, string>; coversWanted: string[] }> {
  const db = await services().db;
  const stored = await listCircleCovers(db, circle);
  const { holds, admins } = await readCoverHolds(circle);
  const covers: Record<string, string> = {};
  const coversWanted: string[] = [];
  for (const { id, book } of books) {
    const kept = stored[id];
    const want = coverKeyFor(
      id,
      book,
      shared,
      ownCoverOf(circle, id) !== null,
      pickCircleCover(holds, id, admins, circleBookKey(book)),
    );
    // A cover kept for an older key still shows until the new one comes.
    if (kept) covers[id] = kept.image;
    if (!satisfies(kept, want)) coversWanted.push(id);
  }
  return { covers, coversWanted };
}

/**
 * Writes a book into any circle, open or not. Admins only. `from` is the suggestion it was (F18):
 * the book takes its id, and one another admin added meanwhile stays as it is.
 */
export async function addCircleBook(
  circle: string,
  input: CircleBookInput,
  from?: { id: string; by: string; size?: PrintedSize },
): Promise<{ ok: true; id: string } | { ok: false; errors: CircleBookError[] }> {
  const errors = validateCircleBook(input);
  if (errors.length > 0) return { ok: false, errors };
  await requireAdmin(circle);
  const { mesh } = services();
  const books = circleBooksFromDoc(await mesh.docJson(circle, CIRCLE_DOC));
  if (from && books.some(b => b.id === from.id)) return { ok: true, id: from.id };
  // React Native has no crypto source for ulid's default.
  const id = from?.id ?? ulid(Date.now(), Math.random);
  const isbn = input.isbn ? toIsbn13(input.isbn) : null;
  const stored: StoredCircleBook = {
    book: {
      title: input.title.trim(),
      author: input.author.trim(),
      ...(isbn ? { isbn } : {}),
      totalPages: input.totalPages,
      wordsPerPage: DEFAULT_WORDS_PER_PAGE,
      startDate: input.startDate,
      targetFinish: input.targetFinish,
    },
    ...(input.binding ? { binding: input.binding } : {}),
    addedAt: nextAddedAt(books, Date.now()),
    ...(from ? { suggestedBy: from.by } : {}),
  };
  await mesh.mapSet(
    circle,
    CIRCLE_DOC,
    BOOKS_COLLECTION,
    id,
    toJsonValue(stored),
  );
  const size = librarySize(input.libraryBookId) ?? from?.size;
  if (size) await writeBookSize(circle, id, size);
  mesh.flush(circle, CIRCLE_DOC, true);
  return { ok: true, id };
}

/** The furthest page any member has logged of a circle book, from their synced docs. */
async function highestPageOf(
  circle: string,
  bookId: string,
  members: Member[],
): Promise<number> {
  const { mesh } = services();
  const logs = await Promise.all(
    members.map(async m =>
      memberLogFromDoc(
        await mesh.docJson(circle, memberDocName(m.address)).catch(() => null),
        bookId,
      ),
    ),
  );
  return highestLoggedPage(logs);
}

/** Each member's log of each circle book, read once per member doc, turned into who reads what. */
async function readingOfMembers(
  circle: string,
  books: { id: string }[],
  addresses: string[],
): Promise<Record<string, MemberReading>> {
  const { mesh } = services();
  const logs: Record<string, Record<string, MemberLog>> = {};
  await Promise.all(
    addresses.map(async address => {
      const doc = await mesh
        .docJson(circle, memberDocName(address))
        .catch(() => null);
      const byBook: Record<string, MemberLog> = {};
      for (const { id } of books) byBook[id] = memberLogFromDoc(doc, id);
      logs[address] = byBook;
    }),
  );
  return readingOf(books, logs);
}

function myDisplayName(members: Member[]): string {
  const me = services().mesh.address();
  return members.find(m => m.address === me)?.name ?? '';
}

/** Gets every circle's missing covers; refreshes Home and the open circle when any came. */
export async function fetchAllCircleCovers(): Promise<number> {
  let fetched = 0;
  for (const { id } of useCircles.getState().circles) {
    const result = await fetchCircleCovers(id).catch(
      (error): Awaited<ReturnType<typeof fetchCircleCovers>> => {
        console.warn('[circle] covers', error);
        return { fetched: 0, reached: false };
      },
    );
    fetched += result.fetched;
    await syncMeshCovers(id).catch(error =>
      console.warn('[circle] covers', error),
    );
    // Only busy or offline stops the rest: one circle's slow book doesn't (2026-12-16).
    if (result.stopped) break;
  }
  if (fetched > 0) await showCircleCovers();
  return fetched;
}

/**
 * Shows covers that changed: Home's cards, the open circle's covers, and any library book on its
 * binding that now has its circle's cover (2026-12-16).
 */
export async function showCircleCovers(): Promise<void> {
  await dressBindings().catch(error => console.warn('[covers]', error));
  await useCircles.getState().refresh();
  const open = useCircle.getState().circleId;
  if (open) {
    const { books, suggestions, shared } = useCircle.getState();
    const covers = await loadCovers(open, [...books, ...suggestions], shared);
    if (useCircle.getState().circleId === open) useCircle.setState(covers);
  }
}

/**
 * Every circle's covers, not just the open one's (2026-12-05): when the circles list changes,
 * when the phone comes back online and when the app comes to the front.
 */
export function attachCircleCovers(): () => void {
  let running: Promise<number> | null = null;
  // After the library's covers: Shelf's books come first (user's decision 2026-12-16).
  const run = () => {
    running ??= coversIdle()
      .then(() => fetchAllCircleCovers())
      .finally(() => {
        running = null;
      });
  };
  // Each library sweep, the retry timer's included, looks at circle covers after it.
  const stopSweeps = onCoverSweep(run);
  let seen = '';
  const stopCircles = useCircles.subscribe(state => {
    const ids = state.circles.map(c => c.id).join(',');
    if (!state.loaded || ids === seen) return;
    seen = ids;
    run();
  });
  let offline = false;
  const stopConnection = watchConnection(now => {
    if (now === 'offline') {
      offline = true;
    } else if (now !== 'unknown' && offline) {
      offline = false;
      run();
    }
  });
  const appState = AppState.addEventListener('change', state => {
    if (state === 'active') run();
  });
  return () => {
    stopSweeps();
    stopCircles();
    stopConnection();
    appState.remove();
  };
}

/** Registers listeners. Call once, before the mesh starts. */
export function attachCircle(): void {
  const { mesh } = services();
  // Covers members hold come over the mesh (2026-12-05); Open Library fills in when none can.
  attachMeshCovers(circle => {
    fetchCircleCovers(circle)
      .then(() => showCircleCovers())
      .catch(error => console.warn('[circle] covers', error));
  });
  attachCirclePhotos();
  const reload = (circle: string) => {
    const state = useCircle.getState();
    if (state.circleId === circle)
      state.load(circle).catch(error => console.warn('[circle]', error));
  };
  mesh.on('connection_undeliverable', e => {
    useCircle.setState(state =>
      state.undelivered.includes(e.peer)
        ? state
        : { undelivered: [...state.undelivered, e.peer] },
    );
  });
  mesh.on('connection_accepted', e => {
    useCircle.setState(state => ({
      undelivered: state.undelivered.filter(a => a !== e.peer),
    }));
  });
  mesh.on('member_added', e => reload(e.circle));
  mesh.on('member_removed', e => reload(e.circle));
  mesh.on('role_changed', e => reload(e.circle));
  mesh.on('doc_changed', e => reload(e.circle));
  mesh.on('doc_too_big', e => {
    if (!e.stopped) return; // a warning: the Debug screen shows it
    stoppedCircles.add(e.circle);
    if (useCircle.getState().circleId === e.circle)
      useCircle.setState({ tooBig: true });
  });
  useCircles.subscribe((state, previous) => {
    if (state.activeCircleId !== previous.activeCircleId) {
      useCircle
        .getState()
        .load(state.activeCircleId)
        .catch(error => console.warn('[circle]', error));
    }
  });
}
