// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from 'zustand';

import { MAX_CIRCLE_MEMBERS } from '../config';
import {
  deleteCircleRequest,
  listCircleRequests,
  saveCircleRequest,
} from '../data/circleRequests';
import {
  addPendingInvite,
  deletePendingInvite,
  pendingCirclesFor,
  pendingInvitePeers,
} from '../data/invites';
import {
  addCircle,
  deleteCircleMessages,
  hasCircle,
  keepRemoved,
  listCircleIds,
  listCircles,
  removeCircle,
  removedCircles,
} from '../data/circles';
import {
  META_COLLECTION,
  NOW_COLLECTION,
  PALETTE_KEY,
  PROFILE_COLLECTION,
  CIRCLE_DOC,
  fromJsonValue,
  joinRequestMessage,
  ownMemberDoc,
  parseJoinRequest,
  toJsonValue,
} from '../domain/docs';
import { resolveBinding } from '../domain/bindings';
import type { BindingName } from '../domain/bindings';
import type { CircleCode } from '../domain/docs';
import { DEFAULT_WORDS_PER_PAGE } from '../domain/library';
import { cleanAbout } from '../domain/profile';
import { cardToFields, shareCard } from '../domain/shareCard';
import type { PictureKind, ProfileLook } from '../domain/profile';
import type { BookMeta } from '../domain/types';
import {
  BACKGROUND_KEY,
  backgroundFromValue,
  backgroundValue,
} from '../domain/circleBackground';
import {
  PLACE_KEY,
  isDefaultPlace,
  placeFromValue,
  placeValue,
} from '../domain/paintingPlace';
import type { PaintingPlace } from '../domain/paintingPlace';
import { validateCircleInput } from '../domain/validate';
import type { CircleInput, CircleInputError } from '../domain/validate';
import { MeshError, toMeshError } from '../mesh/MeshError';
import {
  MAIN_BOOK,
  circleBooksFromDoc,
  matchLibraryBook,
} from '../domain/circleBooks';
import type { PrintedSize } from '../domain/editionFacts';
import { toIsbn13 } from '../domain/isbn';
import { deleteCircleCoversFor, listCircleCovers } from '../data/circleCovers';
import { deleteCirclePhotos } from '../data/circlePhotos';
import type { CircleCover } from '../data/circleCovers';
import { earnBloom, useBloom } from './bloom';
import { meshReady, useIdentity } from './identity';
import { useProfiles } from './profiles';
import { markCircleImported, pagesNeeded, useLibrary } from './library';
import { librarySize, writeBookSize } from './bookSizes';
import { services } from './services';
import { celebrate } from './celebrate';

/** One of a circle's books, as the Circles list shows it. */
export interface CircleListBook {
  /** The circle book's id: `main` for the one it was made with. */
  id: string;
  title: string;
  author: string;
  isbn?: string;
  totalPages: number;
  binding: BindingName;
  /** Its cover on this phone, as a `data:` URI. */
  cover: string | null;
  /** How large the printed book is, where it is known (2026-12-31). */
  size?: PrintedSize;
}

export interface CircleSummary {
  id: string;
  name: string;
  unread: number;
  bookTitle: string | null;
  /** The cloth binding the circle wears, and its colour: the admin's pick, or the title's own. */
  binding: BindingName;
  /** Every book the circle reads, the one it was made with first; none for a chat-only circle. */
  books: CircleListBook[];
  /** The bundled painting it wears, by number (0.11.0); null for none. */
  background: number | null;
  /** Where the painting sits in each view (0.11.1); centred when left out. */
  backgroundPlace?: PaintingPlace;
}

export interface ConnectionRequest {
  from: string;
  name: string;
  circleName: string;
}

/** Someone who scanned a circle's code and asks this phone, an admin's, to add them. */
export interface JoinRequest {
  from: string;
  name: string;
  circleId: string;
  circleName: string;
}

/** The circle this phone has asked to join and not yet been added to. */
export interface PendingJoin {
  circleId: string;
  name: string;
}

interface CirclesState {
  circles: CircleSummary[];
  /** False until the circles have been read from the phone once, so Home can show its skeleton. */
  loaded: boolean;
  activeCircleId: string | null;
  requests: ConnectionRequest[];
  joinRequests: JoinRequest[];
  pendingJoin: PendingJoin | null;
  alarms: Record<string, string>;
  refresh(): Promise<void>;
  createCircle(
    input: CircleInput,
  ): Promise<
    { ok: true; id: string } | { ok: false; errors: CircleInputError[] }
  >;
  openCircle(id: string): void;
  acceptRequest(request: ConnectionRequest): Promise<void>;
  declineRequest(request: ConnectionRequest): Promise<void>;
  /** Asks the admins a scanned circle code names to add this phone. */
  requestJoin(code: CircleCode): Promise<'sent' | 'member'>;
  acceptJoin(request: JoinRequest): Promise<void>;
  declineJoin(request: JoinRequest): Promise<void>;
}

const EMPTY = {
  circles: [],
  loaded: false,
  activeCircleId: null,
  requests: [],
  joinRequests: [],
  pendingJoin: null,
  alarms: {},
};

function myAddress(): string {
  const address = services().mesh.address();
  if (!address)
    throw toMeshError(new Error('SessionNotReady: the mesh is not running'));
  return address;
}

function myName(): string {
  return useIdentity.getState().name ?? '';
}

/**
 * Writes this member's profile doc in a circle: the card of the profile that circle sees (0.10.0),
 * as text values. Older phones read name, about, symbol and colour and ignore the rest.
 */
export async function writeOwnProfile(circle: string): Promise<void> {
  const { mesh } = services();
  const me = myAddress();
  const doc = ownMemberDoc(me, me);
  const profiles = useProfiles.getState();
  const profile = await profiles.forCircle(circle);
  const fields = profile
    ? cardToFields(shareCard(profile, profiles.versions[profile.id] ?? []))
    : legacyFields();
  for (const [key, value] of Object.entries(fields))
    await mesh.mapSet(circle, doc, PROFILE_COLLECTION, key, {
      kind: 'text',
      value,
    });
  await mesh.mapSet(circle, doc, NOW_COLLECTION, 'updatedAt', {
    kind: 'int',
    value: Date.now(),
  });
  mesh.flush(circle, doc);
}

/** A new circle sees the profile that is active now. */
async function seeActiveProfile(circle: string): Promise<void> {
  const { activeId, setCircle } = useProfiles.getState();
  if (activeId) await setCircle(circle, activeId);
}

/** Before a profile exists (never after onboarding): the name and look, as before 0.10.0. */
function legacyFields(): Record<string, string> {
  const { about, symbol, colour } = useIdentity.getState();
  // A look that is none goes as empty text, which readers turn back into none.
  return { name: myName(), about, symbol: symbol ?? '', colour: colour ?? '' };
}

/**
 * Changes the display name: saved on this phone, then written to this member's profile doc in
 * every circle, so members see it when they next sync. A circle that can't be written now (sync
 * not running, say) keeps the old name until the next rename or join. Resolves false for a name
 * that fails validation.
 */
export async function changeMyName(input: string): Promise<boolean> {
  if (!(await useIdentity.getState().rename(input))) return false;
  await rewriteProfiles();
  return true;
}

export async function rewriteProfiles(): Promise<void> {
  const ids = await listCircleIds(await services().db);
  const results = await Promise.allSettled(ids.map(id => writeOwnProfile(id)));
  for (const result of results) {
    if (result.status === 'rejected')
      console.warn('[circles] profile not rewritten', result.reason);
  }
}

/**
 * Saves About, the symbol and colour others see, or the picture choice on this phone, then writes
 * them to this member's profile doc in every circle (one that can't be written now catches up at
 * the next change). Bloom for the first About and the first picture is paid once by its key.
 */
export async function changeMyProfile(patch: {
  about?: string;
  look?: ProfileLook;
  picture?: PictureKind;
}): Promise<void> {
  const identity = useIdentity.getState();
  // Choosing a symbol with the picture still on initials switches it to the symbol, and clearing
  // the symbol while it is the picture goes back to initials.
  const picture =
    patch.picture ??
    (patch.look?.symbol && identity.picture === 'initials'
      ? 'symbol'
      : patch.look && !patch.look.symbol && identity.picture === 'symbol'
      ? 'initials'
      : undefined);
  await identity.saveProfile({ ...patch, picture });
  await rewriteProfiles();
  const { about, picture: kind } = useIdentity.getState();
  const bloom = useBloom.getState();
  if (cleanAbout(about) !== '') await bloom.earn({ kind: 'about' });
  if (kind !== 'initials') await bloom.earn({ kind: 'picture' });
}

export const useCircles = create<CirclesState>()((set, get) => ({
  ...EMPTY,

  async refresh() {
    const { mesh, db } = services();
    const me = mesh.address() ?? '';
    const database = await db;
    const rows = await listCircles(database, me);
    const circles = await Promise.all(
      rows.map(async row => {
        const [book, palette, roomDoc, covers, background, place] =
          await Promise.all([
            mesh
              .mapGet(row.id, CIRCLE_DOC, META_COLLECTION, 'book')
              .catch(() => null),
            mesh
              .mapGet(row.id, CIRCLE_DOC, META_COLLECTION, PALETTE_KEY)
              .catch(() => null),
            mesh.docJson(row.id, CIRCLE_DOC).catch(() => null),
            listCircleCovers(database, row.id).catch(() => ({})),
            mesh
              .mapGet(row.id, CIRCLE_DOC, META_COLLECTION, BACKGROUND_KEY)
              .catch(() => null),
            mesh
              .mapGet(row.id, CIRCLE_DOC, META_COLLECTION, PLACE_KEY)
              .catch(() => null),
          ]);
        const bookTitle = fromJsonValue<BookMeta>(book)?.title ?? null;
        const books: CircleListBook[] = circleBooksFromDoc(roomDoc).map(b => {
          const kept = (covers as Record<string, CircleCover>)[b.id];
          return {
            id: b.id,
            title: b.book.title,
            author: b.book.author,
            ...(b.book.isbn ? { isbn: b.book.isbn } : {}),
            totalPages: b.book.totalPages,
            binding: b.binding,
            // Whatever it was found by (a shared cover id, this phone's copy, the ISBN, the title).
            cover: kept?.image ?? null,
            ...(b.size ? { size: b.size } : {}),
          };
        });
        return {
          ...row,
          bookTitle,
          binding: resolveBinding(
            palette?.kind === 'text' ? palette.value : undefined,
            bookTitle ?? row.name,
          ),
          books,
          background: backgroundFromValue(background),
          backgroundPlace: placeFromValue(place),
        };
      }),
    );
    set({ circles, loaded: true });
  },

  async createCircle(input) {
    const { links, books: library } = useLibrary.getState();
    // Which shelf book this is (1.1): the one picked, or with nothing said, one that surely is it.
    const match =
      input.libraryBookId === undefined && !input.noBook
        ? matchLibraryBook(library, links, null, input)
        : null;
    const libraryBookId =
      input.libraryBookId ??
      (match?.kind === 'same' ? match.book.id : undefined);
    const errors = validateCircleInput(input, pagesNeeded(libraryBookId));
    if (errors.length > 0) return { ok: false, errors };
    await meshReady();
    const { mesh, db } = services();
    const name = input.name.trim();
    const id = await mesh.createCircle(name);
    await addCircle(await db, id, name, Date.now());
    await seeActiveProfile(id);
    await mesh.watchCircle(id);
    if (input.background !== undefined)
      await mesh.mapSet(
        id,
        CIRCLE_DOC,
        META_COLLECTION,
        BACKGROUND_KEY,
        backgroundValue(input.background),
      );
    if (input.backgroundPlace && !isDefaultPlace(input.backgroundPlace))
      await mesh.mapSet(
        id,
        CIRCLE_DOC,
        META_COLLECTION,
        PLACE_KEY,
        placeValue(input.backgroundPlace),
      );
    if (input.binding) {
      await mesh.mapSet(id, CIRCLE_DOC, META_COLLECTION, PALETTE_KEY, {
        kind: 'text',
        value: input.binding,
      });
    }
    if (input.noBook) {
      // A circle for chat and meetups only (0.11.0): no book yet, nothing for the library.
      mesh.flush(id, CIRCLE_DOC, true);
      await writeOwnProfile(id);
    } else {
      const isbn = input.isbn ? toIsbn13(input.isbn) : null;
      const book: BookMeta = {
        title: input.title.trim(),
        author: input.author.trim(),
        ...(isbn ? { isbn } : {}),
        totalPages: input.totalPages,
        wordsPerPage: DEFAULT_WORDS_PER_PAGE,
        startDate: input.startDate,
        targetFinish: input.targetFinish,
      };
      await mesh.mapSet(
        id,
        CIRCLE_DOC,
        META_COLLECTION,
        'book',
        toJsonValue(book),
      );
      const size = librarySize(libraryBookId);
      if (size) await writeBookSize(id, MAIN_BOOK, size);
      mesh.flush(id, CIRCLE_DOC, true);
      await writeOwnProfile(id);
      // You made the circle to read its book, so the book joins your library, linked.
      await markCircleImported(id);
      await useLibrary.getState().readCircleBook(
        id,
        {
          id: MAIN_BOOK,
          book,
          binding: resolveBinding(input.binding, book.title),
          addedAt: 0,
        },
        libraryBookId,
        { move: !input.keepPile },
      );
    }
    await get().refresh();
    celebrate('circle');
    await earnBloom({ kind: 'circleCreate', circleId: id });
    return { ok: true, id };
  },

  openCircle(id) {
    set({ activeCircleId: id });
  },

  async acceptRequest(request) {
    await meshReady();
    await services().mesh.acceptConnection(request.from, myName());
    dropRequest(request);
  },

  async declineRequest(request) {
    await meshReady();
    await services().mesh.declineConnection(request.from);
    dropRequest(request);
  },

  async requestJoin(code) {
    await meshReady();
    const { mesh, db } = services();
    if (await hasCircle(await db, code.id)) return 'member';
    const me = myAddress();
    set({ pendingJoin: { circleId: code.id, name: code.name } });
    let sent = 0;
    let lastError: unknown = null;
    for (const admin of code.admins.filter(a => a !== me)) {
      try {
        await mesh.connectTo(admin, myName(), joinRequestMessage(code.id));
        sent++;
      } catch (error) {
        lastError = error;
      }
    }
    if (sent === 0) {
      set({ pendingJoin: null });
      throw toMeshError(lastError ?? new Error('No admin to ask'));
    }
    return 'sent';
  },

  async acceptJoin(request) {
    await meshReady();
    const { mesh, db } = services();
    const info = await mesh.circleInfo(request.circleId);
    if (info?.members.includes(request.from)) {
      // Another admin added them first.
      await mesh.acceptConnection(request.from, myName());
      dropJoinRequest(request);
      return;
    }
    if (info && info.members.length >= MAX_CIRCLE_MEMBERS) {
      throw new MeshError(
        'CIRCLE_FULL',
        `Circles hold at most ${MAX_CIRCLE_MEMBERS} members`,
      );
    }
    await addPendingInvite(
      await db,
      request.from,
      request.circleId,
      Date.now(),
    );
    await mesh.acceptConnection(request.from, myName());
    dropJoinRequest(request);
    // The request carried their key package, so the invite can go now.
    await sendPendingInvites(request.from);
  },

  async declineJoin(request) {
    await meshReady();
    await services().mesh.declineConnection(request.from);
    dropJoinRequest(request);
  },
}));

function dropJoinRequest(request: JoinRequest): void {
  useCircles.setState(state => ({
    joinRequests: state.joinRequests.filter(
      r => r.from !== request.from || r.circleId !== request.circleId,
    ),
  }));
  services()
    .db.then(db => deleteCircleRequest(db, { kind: 'join', ...request }))
    .catch(report);
}

/** Keeps a join request only if this phone holds the circle and is one of its admins. */
async function addJoinRequest(
  from: string,
  name: string,
  circleId: string,
): Promise<void> {
  const { mesh, db } = services();
  if (!(await hasCircle(await db, circleId))) return;
  const me = mesh.address();
  const roles = await mesh.roles(circleId);
  if (!me || roles[me] !== 'admin') return;
  const circleName =
    useCircles.getState().circles.find(c => c.id === circleId)?.name ??
    (await mesh.circleInfo(circleId))?.name ??
    'your circle';
  showJoinRequest({ from, name, circleId, circleName });
  await saveCircleRequest(
    await db,
    { kind: 'join', from, name, circleId, circleName },
    Date.now(),
  );
}

function showJoinRequest(request: JoinRequest): void {
  useCircles.setState(state =>
    state.joinRequests.some(
      r => r.from === request.from && r.circleId === request.circleId,
    )
      ? state
      : { joinRequests: [...state.joinRequests, request] },
  );
}

function showRequest(request: ConnectionRequest): void {
  useCircles.setState(state => {
    const known = state.requests.some(
      r => r.from === request.from && r.circleName === request.circleName,
    );
    return known ? state : { requests: [...state.requests, request] };
  });
}

/** Shows requests kept from before a restart (2026-12-05), and sends invites still owed. */
async function restoreRequests(): Promise<void> {
  const database = await services().db;
  for (const row of await listCircleRequests(database)) {
    const { from, name, circleName } = row;
    if (row.kind === 'invite') showRequest({ from, name, circleName });
    // A join request is kept only while this phone still holds the circle.
    else if (await hasCircle(database, row.circleId))
      showJoinRequest({ from, name, circleName, circleId: row.circleId });
    else await deleteCircleRequest(database, row);
  }
  for (const peer of await pendingInvitePeers(database))
    await sendPendingInvites(peer);
}

function dropRequest(request: ConnectionRequest): void {
  useCircles.setState(state => ({
    requests: state.requests.filter(
      r => r.from !== request.from || r.circleName !== request.circleName,
    ),
  }));
  services()
    .db.then(db => deleteCircleRequest(db, { kind: 'invite', ...request }))
    .catch(report);
}

async function joinCircle(circle: string, circleName?: string): Promise<void> {
  const { mesh, db } = services();
  const database = await db;
  if ((await removedCircles(database)).includes(circle)) return;
  if (await hasCircle(database, circle)) return;
  const name =
    circleName ?? (await mesh.circleInfo(circle))?.name ?? 'Reading circle';
  await addCircle(database, circle, name, Date.now());
  await seeActiveProfile(circle);
  // A circle joined in 0.9 adds nothing to the library: you choose "I'm reading this".
  await markCircleImported(circle);
  await mesh.watchCircle(circle);
  await writeOwnProfile(circle);
  if (useCircles.getState().pendingJoin?.circleId === circle)
    useCircles.setState({ pendingJoin: null });
  await useCircles.getState().refresh();
  celebrate('circle');
  await earnBloom({ kind: 'circleJoin', circleId: circle });
}

/**
 * Sends the invites this phone owes a peer who accepted. Those that fail stay in
 * `pending_invites` and are tried again when the peer is next seen and at the next start.
 */
async function sendPendingInvites(peer: string): Promise<void> {
  const { mesh, db } = services();
  const database = await db;
  for (const circle of await pendingCirclesFor(database, peer)) {
    try {
      await mesh.invite(circle, peer);
      await deletePendingInvite(database, peer, circle);
    } catch (error) {
      report(error);
    }
  }
}

/**
 * Takes a circle off this phone, the same whether you left or were removed (2026-12-05): its
 * row, chat marks, shared items, covers, owed invites and join requests, and its library links.
 */
export async function forgetCircleHere(circle: string): Promise<void> {
  const database = await services().db;
  await removeCircle(database, circle);
  await deleteCircleCoversFor(database, circle);
  await deleteCirclePhotos(database, circle);
  await useLibrary.getState().forgetCircle(circle);
  useCircles.setState(state => ({
    activeCircleId:
      state.activeCircleId === circle ? null : state.activeCircleId,
    joinRequests: state.joinRequests.filter(r => r.circleId !== circle),
  }));
  await useCircles.getState().refresh();
}

/**
 * Takes a circle with nobody else in it off this phone, its chats too (1.1: the demo's). The SDK
 * lets no last admin leave and deletes no group, so the group stays in it, unseen and not synced:
 * its id is kept first, so no launch brings it back.
 */
export async function removeCircleForGood(circle: string): Promise<void> {
  const database = await services().db;
  await keepRemoved(database, circle);
  await deleteCircleMessages(database, circle);
  await forgetCircleHere(circle);
}

/** Adds circles the SDK knows about that local storage missed. */
async function reconcileCircles(): Promise<void> {
  const { mesh } = services();
  for (const circle of await mesh.listCircles()) await joinCircle(circle);
  await useCircles.getState().refresh();
}

const report = (error: unknown) =>
  console.warn('[circles]', toMeshError(error).message);

/** Registers listeners. Call once, before the mesh starts. */
export function attachCircles(): void {
  const { mesh, db } = services();

  mesh.on('connection_request', e => {
    const joinId = parseJoinRequest(e.initialMessage);
    if (joinId) {
      addJoinRequest(e.from, e.name, joinId).catch(report);
      return;
    }
    const request = {
      from: e.from,
      name: e.name,
      circleName: e.initialMessage ?? 'a reading circle',
    };
    showRequest(request);
    db.then(database =>
      saveCircleRequest(database, { kind: 'invite', ...request }, Date.now()),
    ).catch(report);
  });

  mesh.on('connection_accepted', e => {
    sendPendingInvites(e.peer).catch(report);
  });

  mesh.on('neighbor_seen', e => {
    sendPendingInvites(e.address).catch(report);
  });

  mesh.on('member_added', e => {
    if (e.address === mesh.address())
      joinCircle(e.circle, e.circleName).catch(report);
  });

  mesh.on('member_removed', e => {
    if (e.address !== mesh.address()) return;
    forgetCircleHere(e.circle).catch(report);
  });

  mesh.on('chat_received', () => {
    useCircles.getState().refresh().catch(report);
  });

  mesh.on('doc_changed', e => {
    if (e.doc === CIRCLE_DOC) useCircles.getState().refresh().catch(report);
  });

  mesh.on('membership_alarm', e => {
    useCircles.setState(state => ({
      alarms: { ...state.alarms, [e.circle]: e.actor },
    }));
  });

  // Follows the mesh coming up and the phone being reset.
  useIdentity.subscribe((state, previous) => {
    if (state.address && !previous.address) {
      reconcileCircles().catch(report);
      restoreRequests().catch(report);
    }
    if (!state.address && previous.address) useCircles.setState(EMPTY);
  });
}
