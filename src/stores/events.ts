// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState } from 'react-native';
import { ulid } from 'ulid';
import { create } from 'zustand';

import {
  CIRCLE_DOC,
  EVENTS_DOC,
  ITEMS_COLLECTION,
  RESPONSES_COLLECTION,
  RSVP_DOC,
  memberDocName,
  ownCheckInKey,
  ownCheckInOpenKey,
  ownRsvpKey,
  shortAddress,
  toJsonValue,
} from '../domain/docs';
import { eventsFromDoc, responsesFromDoc } from '../domain/eventDocs';
import type { Responses } from '../domain/eventDocs';
import {
  canRsvpGoing,
  checkInStatus,
  endSeries,
  inEventMode,
  isCheckInOpen,
  isSeriesChange,
  listOccurrences,
  upcomingOccurrences,
} from '../domain/events';
import type { CheckInStatus, UpcomingItem } from '../domain/events';
import { hostNearAt } from '../domain/presence';
import type { ProfileLook } from '../domain/profile';
import { docToCard } from '../domain/shareCard';
import type { ShareCard } from '../domain/shareCard';
import type { BookSuggestion } from '../domain/bookSuggestions';
import type { CircleEvent, Rsvp } from '../domain/types';
import { validateEvent } from '../domain/validate';
import type { EventError } from '../domain/validate';
import { MeshError, toMeshError } from '../mesh/MeshError';
import type { Role } from '../mesh/MeshService';
import { requireAdmin } from './admin';
import { meshReady, useIdentity } from './identity';
import { useNearby } from './nearby';
import { useCircles } from './circles';
import { useLibrary } from './library';
import { useUnlocks } from './unlocks';
import { askToNotify } from './notifyPermission';
import { services } from './services';
import { readSuggestions } from './suggestedBooks';
import { deviceTimeZone } from './stats';

/** Doc changes arrive in bursts while phones catch up, so reload at most this often. */
export const EVENTS_DEBOUNCE_MS = 300;
/** How often the clock behind event mode and check-in moves while the app is open. */
export const EVENTS_TICK_MS = 30_000;

export interface CircleMember {
  address: string;
  name: string;
  role: Role;
  about: string;
  look: ProfileLook;
  card: ShareCard;
}

export interface CircleEvents {
  circleId: string;
  circleName: string;
  events: CircleEvent[];
  responses: Responses;
  members: CircleMember[];
  myRole: Role | null;
  /** Books members suggest (F18), for the notices. */
  suggestions?: BookSuggestion[];
}

/** What an admin fills in. The id, and cancelling, are the store's business. */
export type EventDraft = Omit<CircleEvent, 'id' | 'cancelled'>;

export class EventInvalidError extends Error {
  constructor(readonly errors: EventError[]) {
    super(errors.join(', '));
    this.name = 'EventInvalidError';
  }
}

export class EventFullError extends Error {
  constructor() {
    super('This meetup is full');
    this.name = 'EventFullError';
  }
}

export class CheckInRefusedError extends Error {
  constructor(readonly status: CheckInStatus) {
    super(`Check-in refused: ${status}`);
    this.name = 'CheckInRefusedError';
  }
}

interface EventsState {
  byCircle: Record<string, CircleEvents>;
  /** The clock the screens use, moved every 30 seconds while the app is open. */
  now: number;
  refresh(circleId?: string): Promise<void>;
  createEvent(circleId: string, draft: EventDraft): Promise<string>;
  /** Returns the event's id, which is new when the edit starts a new series. */
  updateEvent(
    circleId: string,
    eventId: string,
    draft: EventDraft,
  ): Promise<string>;
  cancelEvent(circleId: string, eventId: string): Promise<void>;
  rsvp(
    circleId: string,
    eventId: string,
    n: number,
    answer: Rsvp,
  ): Promise<void>;
  openCheckIn(circleId: string, eventId: string, n: number): Promise<void>;
  closeCheckIn(circleId: string, eventId: string, n: number): Promise<void>;
  checkIn(circleId: string, eventId: string, n: number): Promise<void>;
}

function myAddress(): string {
  const address = services().mesh.address();
  if (!address)
    throw toMeshError(new Error('SessionNotReady: the mesh is not running'));
  return address;
}

async function loadCircle(
  circleId: string,
  circleName: string,
): Promise<CircleEvents> {
  const { mesh } = services();
  const [eventsDoc, rsvpDoc, roles, info] = await Promise.all([
    mesh.docJson(circleId, EVENTS_DOC).catch(() => null),
    mesh.docJson(circleId, RSVP_DOC).catch(() => null),
    mesh.roles(circleId).catch(() => ({} as Record<string, Role>)),
    mesh.circleInfo(circleId).catch(() => null),
  ]);
  const addresses = info?.members ?? Object.keys(roles);
  const members = await Promise.all(
    addresses.map(async address => {
      const doc = await mesh
        .docJson(circleId, memberDocName(address))
        .catch(() => null);
      const card = docToCard(doc);
      return {
        address,
        name: card.name !== '' ? card.name : shortAddress(address),
        role: roles[address] ?? 'member',
        about: card.about ?? '',
        look: { symbol: card.symbol, colour: card.colour },
        card,
      };
    }),
  );
  const me = mesh.address();
  const { suggestions } = await readSuggestions(circleId);
  return {
    circleId,
    circleName,
    events: eventsFromDoc(eventsDoc),
    responses: responsesFromDoc(rsvpDoc),
    members,
    myRole: me && roles[me] ? roles[me] : null,
    suggestions,
  };
}

function findEvent(circleId: string, eventId: string): CircleEvent {
  const event = useEvents
    .getState()
    .byCircle[circleId]?.events.find(e => e.id === eventId);
  if (!event)
    throw new MeshError('UNKNOWN', 'That meetup is not on this phone');
  return event;
}

async function writeEvent(circleId: string, event: CircleEvent): Promise<void> {
  const { mesh } = services();
  await mesh.mapSet(
    circleId,
    EVENTS_DOC,
    ITEMS_COLLECTION,
    event.id,
    toJsonValue(event),
  );
}

async function writeResponse(
  circleId: string,
  key: string,
  value: Responses[string],
): Promise<void> {
  const { mesh } = services();
  await mesh.mapSet(
    circleId,
    RSVP_DOC,
    RESPONSES_COLLECTION,
    key,
    typeof value === 'number'
      ? { kind: 'int', value }
      : { kind: 'text', value },
  );
}

function checkValid(event: CircleEvent): void {
  const result = validateEvent(event, deviceTimeZone());
  if (!result.ok) throw new EventInvalidError(result.errors);
}

/** One refresh per circle at a time; a request during one triggers one more pass. */
const inFlight = new Map<string, Promise<void>>();
const dirty = new Set<string>();

async function refreshCircle(circleId: string): Promise<void> {
  const running = inFlight.get(circleId);
  if (running) {
    dirty.add(circleId);
    return running;
  }
  const run = async () => {
    do {
      dirty.delete(circleId);
      const summary = useCircles
        .getState()
        .circles.find(r => r.id === circleId);
      if (!summary) {
        useEvents.setState(state => {
          const byCircle = { ...state.byCircle };
          delete byCircle[circleId];
          return { byCircle };
        });
        break;
      }
      const loaded = await loadCircle(circleId, summary.name);
      if (useCircles.getState().circles.some(r => r.id === circleId)) {
        useEvents.setState(state => ({
          byCircle: { ...state.byCircle, [circleId]: loaded },
        }));
      }
    } while (dirty.has(circleId));
  };
  const promise = run().finally(() => inFlight.delete(circleId));
  inFlight.set(circleId, promise);
  return promise;
}

export const useEvents = create<EventsState>()((set, get) => ({
  byCircle: {},
  now: Date.now(),

  async refresh(circleId) {
    if (circleId) return refreshCircle(circleId);
    const ids = useCircles.getState().circles.map(r => r.id);
    const known = new Set(ids);
    set(state => ({
      byCircle: Object.fromEntries(
        Object.entries(state.byCircle).filter(([id]) => known.has(id)),
      ),
    }));
    await Promise.all(ids.map(refreshCircle));
  },

  async createEvent(circleId, draft) {
    await meshReady();
    await requireAdmin(circleId);
    const event: CircleEvent = { ...draft, id: ulid(Date.now(), Math.random) };
    checkValid(event);
    await writeEvent(circleId, event);
    services().mesh.flush(circleId, EVENTS_DOC, true);
    await refreshCircle(circleId);
    return event.id;
  },

  async updateEvent(circleId, eventId, draft) {
    await meshReady();
    await requireAdmin(circleId);
    const before = findEvent(circleId, eventId);
    const after: CircleEvent = { ...draft, id: eventId };
    checkValid(after);
    if (isSeriesChange(before, after)) {
      // RSVPs are keyed by occurrence index, so a moved series gets a new id.
      const next = { ...after, id: ulid(Date.now(), Math.random) };
      await writeEvent(
        circleId,
        endSeries(before, Date.now(), deviceTimeZone()),
      );
      await writeEvent(circleId, next);
      services().mesh.flush(circleId, EVENTS_DOC, true);
      await refreshCircle(circleId);
      return next.id;
    }
    await writeEvent(circleId, after);
    services().mesh.flush(circleId, EVENTS_DOC, true);
    await refreshCircle(circleId);
    return eventId;
  },

  async cancelEvent(circleId, eventId) {
    await meshReady();
    await requireAdmin(circleId);
    await writeEvent(circleId, {
      ...findEvent(circleId, eventId),
      cancelled: true,
    });
    services().mesh.flush(circleId, EVENTS_DOC, true);
    await refreshCircle(circleId);
  },

  async rsvp(circleId, eventId, n, answer) {
    await meshReady();
    const me = myAddress();
    const event = findEvent(circleId, eventId);
    const responses = get().byCircle[circleId]?.responses ?? {};
    if (answer === 'going' && !canRsvpGoing(event, n, responses, me))
      throw new EventFullError();
    await writeResponse(circleId, ownRsvpKey(me, eventId, n, me), answer);
    services().mesh.flush(circleId, RSVP_DOC, true);
    await refreshCircle(circleId);
    askToNotify();
  },

  async openCheckIn(circleId, eventId, n) {
    await meshReady();
    const me = myAddress();
    const event = findEvent(circleId, eventId);
    const now = Date.now();
    const occurrence = listOccurrences(event, deviceTimeZone()).find(
      o => o.n === n,
    );
    if (event.cancelled || !occurrence || !inEventMode(occurrence, now)) {
      throw new CheckInRefusedError(
        event.cancelled ? 'cancelled' : 'not_started',
      );
    }
    await writeResponse(
      circleId,
      ownCheckInOpenKey(me, eventId, n, event.hostAddress),
      now,
    );
    // The host is at their own meetup.
    await writeResponse(circleId, ownCheckInKey(me, eventId, n, me), now);
    services().mesh.flush(circleId, RSVP_DOC, true);
    await refreshCircle(circleId);
    // Checking in pays Bloom for the circle's book in your library. Nothing opens over a meetup.
    const { links, reads } = useLibrary.getState();
    await useUnlocks
      .getState()
      .earnMeetup(circleId, eventId, links, reads, now)
      .catch(error => console.warn('[unlocks]', error));
  },

  async closeCheckIn(circleId, eventId, n) {
    await meshReady();
    const me = myAddress();
    const event = findEvent(circleId, eventId);
    await writeResponse(
      circleId,
      ownCheckInOpenKey(me, eventId, n, event.hostAddress),
      0,
    );
    services().mesh.flush(circleId, RSVP_DOC, true);
    await refreshCircle(circleId);
  },

  async checkIn(circleId, eventId, n) {
    await meshReady();
    const me = myAddress();
    const event = findEvent(circleId, eventId);
    const now = Date.now();
    const status = checkInStatus(
      event,
      n,
      {
        now,
        hostNearAt: hostNearAt(useNearby.getState(), event.hostAddress, now),
        responses: get().byCircle[circleId]?.responses ?? {},
        me,
      },
      deviceTimeZone(),
    );
    if (status !== 'ready') throw new CheckInRefusedError(status);
    await writeResponse(circleId, ownCheckInKey(me, eventId, n, me), now);
    services().mesh.flush(circleId, RSVP_DOC, true);
    await refreshCircle(circleId);
  },
}));

/** Every coming meetup across the circles on this phone, soonest first. */
export function upcoming(
  state: Pick<EventsState, 'byCircle' | 'now'>,
): UpcomingItem[] {
  return upcomingOccurrences(
    Object.values(state.byCircle),
    state.now,
    deviceTimeZone(),
  );
}

/** Meetups in event mode right now, and whether their host has opened check-in. */
export function activeMeetups(
  state: Pick<EventsState, 'byCircle' | 'now'>,
): (UpcomingItem & { checkInOpen: boolean })[] {
  return upcoming(state)
    .filter(
      item => !item.event.cancelled && inEventMode(item.occurrence, state.now),
    )
    .map(item => ({
      ...item,
      checkInOpen: isCheckInOpen(
        state.byCircle[item.circleId]?.responses ?? {},
        item.event,
        item.occurrence.n,
      ),
    }));
}

const report = (error: unknown) =>
  console.warn('[events]', toMeshError(error).message);

/**
 * During a meetup the mesh has to stay up so the circle's phones catch up with each other.
 * The SDK keeps running in the background (Android runs its foreground service whenever the
 * mesh does), so this only restarts it if it has failed.
 */
function keepMeshUp(): void {
  const identity = useIdentity.getState();
  // Only sync the reader started: a meetup never starts it (2026-12-28).
  if (identity.sync !== 'failed') return;
  if (activeMeetups(useEvents.getState()).length === 0) return;
  identity.startSync().catch(report);
}

/** Registers listeners. Call once, before the mesh starts. Returns a function that stops the clock. */
export function attachEvents(): () => void {
  const { mesh } = services();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const schedule = (circleId: string) => {
    const existing = timers.get(circleId);
    if (existing) clearTimeout(existing);
    timers.set(
      circleId,
      setTimeout(() => {
        timers.delete(circleId);
        refreshCircle(circleId).catch(report);
      }, EVENTS_DEBOUNCE_MS),
    );
  };

  mesh.on('doc_changed', e => {
    if (
      e.doc === EVENTS_DOC ||
      e.doc === RSVP_DOC ||
      e.doc === CIRCLE_DOC ||
      e.doc.startsWith('p.')
    )
      schedule(e.circle);
  });
  mesh.on('member_added', e => schedule(e.circle));
  mesh.on('member_removed', e => schedule(e.circle));
  mesh.on('role_changed', e => schedule(e.circle));

  useCircles.subscribe((state, previous) => {
    if (state.circles !== previous.circles)
      useEvents.getState().refresh().catch(report);
  });

  let ticker: ReturnType<typeof setInterval> | null = null;
  const tick = () => {
    useEvents.setState({ now: Date.now() });
    keepMeshUp();
  };
  const startTicking = () => {
    tick();
    if (!ticker) ticker = setInterval(tick, EVENTS_TICK_MS);
  };
  const stopTicking = () => {
    if (ticker) clearInterval(ticker);
    ticker = null;
  };
  const subscription = AppState.addEventListener('change', next =>
    next === 'active' ? startTicking() : stopTicking(),
  );
  if (AppState.currentState === 'active') startTicking();
  return () => {
    subscription.remove();
    stopTicking();
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  };
}
