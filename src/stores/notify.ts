// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Posts notifications as things arrive, keeps the meetup and reading reminders scheduled, and keeps
 * the app's badge at the number of notices waiting. The words, and what to post or schedule, are
 * `domain/notify.ts` and `domain/reminders.ts`; this listens to the mesh and the stores.
 */
import { AppState } from 'react-native';

import { listBlocked } from '../data/direct';
import { listFriends } from '../data/friends';
import { listPeople } from '../data/people';
import { decodeChat, shortAddress } from '../domain/docs';
import { friendState } from '../domain/friends';
import { listCircleRequests } from '../data/circleRequests';
import type { Post } from '../domain/notify';
import { listLoans } from '../data/loans';
import {
  isRequest,
  messagePost,
  requestPosts,
  threadOf,
} from '../domain/notify';
import { knownName } from '../domain/people';
import {
  loanReminders,
  meetupReminders,
  readingReminders,
} from '../domain/reminders';
import { localDate } from '../domain/week';
import type { IncomingChat, IncomingDirect } from '../mesh/MeshService';
import type { Notifier } from '../notify/Notifier';
import { useBloom } from './bloom';
import { readOwnPage, useChat } from './chat';
import { useCircles } from './circles';
import { noteDebug } from './debug';
import { deviceTimeZone } from './device';
import { useDirect } from './direct';
import { useEvents } from './events';
import { useFriends } from './friends';
import { useIdentity } from './identity';
import { useLibrary } from './library';
import { useLoans } from './loans';
import { noticesNow, useNoticeState } from './notices';
import { useNotificationPrefs } from './notificationPrefs';
import { usePeople } from './people';
import { services } from './services';

export { noticesNow };

const warn = (error: unknown) => console.warn('[notify]', error);

/** The screens a chat shows on. Their stores stay open while another tab covers them. */
const DIRECT_ROUTE = 'Direct';
const CIRCLE_CHAT_ROUTE = 'CircleHome';

export interface NotifyScreen {
  /** The name of the screen in front, if any. */
  focusedRoute(): string | null;
}

const isActive = () => AppState.currentState === 'active';

async function nameOf(address: string, circleId?: string): Promise<string> {
  const member = circleId
    ? useEvents
        .getState()
        .byCircle[circleId]?.members.find(m => m.address === address)?.name
    : undefined;
  if (member) return member;
  const people = await listPeople(await services().db);
  return (
    knownName(people.find(p => p.address === address)) ?? shortAddress(address)
  );
}

/**
 * How long a message took to become a notification (2026-12-05), for the Debug screen: from when
 * it was sent (the sender's clock) and from when this phone's app got it.
 */
async function postTimed(
  notifier: Notifier,
  post: Post,
  sentAt: number,
  receivedAt: number,
): Promise<void> {
  await notifier.post(post);
  const now = Date.now();
  noteDebug(
    'notify.posted',
    `sent→posted ${Math.round((now - sentAt) / 1000)} s, received→posted ${
      now - receivedAt
    } ms`,
    now,
  );
}

async function onDirect(
  notifier: Notifier,
  screen: NotifyScreen,
  message: IncomingDirect,
): Promise<void> {
  const receivedAt = Date.now();
  // The sink stored it, so it is no hello or friend signal, and its sender isn't blocked.
  const envelope = decodeChat(message.body);
  const post = messagePost({
    kind: 'direct',
    messageId: message.messageId,
    conversationId: message.sender,
    senderName: await nameOf(message.sender),
    circleName: null,
    text: envelope.text,
    spoiler: envelope.spoiler === true,
    page: 0,
    readerPage: 0,
    prefs: useNotificationPrefs.getState().choices,
    active: isActive(),
    viewing:
      screen.focusedRoute() === DIRECT_ROUTE &&
      useDirect.getState().peer === message.sender,
  });
  if (post) await postTimed(notifier, post, message.ts, receivedAt);
}

async function onChat(
  notifier: Notifier,
  screen: NotifyScreen,
  message: IncomingChat,
): Promise<void> {
  const receivedAt = Date.now();
  // Circle messages from someone you blocked are stored, but never announced.
  if ((await listBlocked(await services().db)).includes(message.sender)) return;
  const envelope = decodeChat(message.body);
  const bookId = envelope.book ?? null;
  const chat = useChat.getState();
  const viewing =
    screen.focusedRoute() === CIRCLE_CHAT_ROUTE &&
    chat.circleId === message.circle &&
    chat.bookId === bookId;
  const post = messagePost({
    kind: 'circle',
    messageId: message.messageId,
    conversationId: message.circle,
    senderName: await nameOf(message.sender, message.circle),
    circleName:
      useCircles.getState().circles.find(c => c.id === message.circle)?.name ??
      null,
    text: envelope.text,
    spoiler: envelope.spoiler === true,
    page: envelope.page,
    readerPage: await readOwnPage(message.circle, bookId),
    prefs: useNotificationPrefs.getState().choices,
    active: isActive(),
    viewing,
  });
  if (post) await postTimed(notifier, post, message.ts, receivedAt);
}

/** Meetups, or null while what this phone holds isn't all loaded. */
function meetupsNow(now: number) {
  const { meshStatus, address } = useIdentity.getState();
  const { circles, loaded } = useCircles.getState();
  const { byCircle } = useEvents.getState();
  // Before the mesh is up a circle's meetups read as none, which would cancel good reminders.
  if (meshStatus !== 'running' || !address || !loaded) return null;
  if (circles.some(c => !byCircle[c.id])) return null;
  return meetupReminders({
    circles: circles.flatMap(c => byCircle[c.id] ?? []),
    me: address,
    now,
    timeZone: deviceTimeZone(),
    prefs: useNotificationPrefs.getState().choices,
  });
}

function readingNow(now: number) {
  const { sessions, loaded } = useLibrary.getState();
  if (!loaded) return null;
  const timeZone = deviceTimeZone();
  const today = localDate(now, timeZone);
  return readingReminders({
    now,
    timeZone,
    prefs: useNotificationPrefs.getState().choices,
    loggedToday: sessions.some(s => localDate(s.endedAt, timeZone) === today),
  });
}

async function scheduleNow(now: number): Promise<void> {
  const { notifier } = services();
  if (!notifier || useIdentity.getState().phase !== 'ready') return;
  const meetups = meetupsNow(now);
  if (meetups) await notifier.replaceScheduled('meetup:', meetups);
  const reading = readingNow(now);
  if (reading) await notifier.replaceScheduled('reading:', reading);
  await notifier.replaceScheduled(
    'loan:',
    loanReminders({
      loans: useLoans.getState().loans,
      now,
      timeZone: deviceTimeZone(),
    }),
  );
}

let scheduling: Promise<void> = Promise.resolve();

/** Brings what is scheduled in line with the meetups, your log and your choices. One at a time. */
export function syncReminders(now = Date.now()): Promise<void> {
  scheduling = scheduling.then(() => scheduleNow(now)).catch(warn);
  return scheduling;
}

/** Runs `run` once for each burst of calls. */
function coalesced(run: () => unknown): () => void {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    setImmediate(() => {
      queued = false;
      run();
    });
  };
}

const LOAN_NOTICES = [
  'loan-offer',
  'loan-giveback',
  'loan-accepted',
  'loan-returned',
];

/** Requests already announced, or waiting before the app started. */
function requestAnnouncer(notifier: Notifier) {
  const known = new Set<string>();
  /** Those waiting at the last look: one that has gone may be announced if it comes back. */
  let present = new Set<string>();
  /** Circles whose suggestions were read since the app opened. */
  const circlesRead = new Set<string>();
  // Read before the mesh starts, so nothing that arrives now is taken for old news.
  // Friendships, loans and kept circle invites from before this launch aren't news either.
  const waiting = services()
    .db.then(async db => {
      for (const f of await listFriends(db)) {
        const state = friendState(f, Date.now());
        if (state === 'pending_in') known.add(`friend-ask:${f.address}`);
        if (state === 'active') known.add(`friend-new:${f.address}:${f.since}`);
      }
      for (const loan of await listLoans(db))
        for (const kind of LOAN_NOTICES) known.add(`${kind}:${loan.id}`);
      for (const r of await listCircleRequests(db))
        known.add(
          r.kind === 'join'
            ? `join:${r.from}:${r.circleId}`
            : `invite:${r.from}:${r.circleName}`,
        );
    })
    .catch(warn);

  return async () => {
    await waiting;
    if (useIdentity.getState().phase === 'onboarding') {
      await notifier.setBadge(0);
      return;
    }
    const notices = noticesNow(Date.now());
    // What a circle held when it was first read is from before this launch, so it isn't news.
    for (const [circleId, { suggestions }] of Object.entries(
      useEvents.getState().byCircle,
    )) {
      if (circlesRead.has(circleId)) continue;
      circlesRead.add(circleId);
      for (const s of suggestions ?? [])
        known.add(`suggestion:${circleId}:${s.id}`);
    }
    const posts = requestPosts(
      notices,
      known,
      useNotificationPrefs.getState().choices,
    );
    const now = new Set(notices.filter(isRequest).map(n => n.id));
    for (const id of present) if (!now.has(id)) known.delete(id);
    for (const id of now) known.add(id);
    present = now;
    for (const post of posts) await notifier.post(post);
    await notifier.setBadge(notices.length);
  };
}

/** Call once, before the mesh starts. Returns a function that stops listening. */
export function attachNotify(screen: NotifyScreen): () => void {
  const { mesh, notifier } = services();
  if (!notifier) return () => {};

  const announce = requestAnnouncer(notifier);
  let stopped = false;
  const look = coalesced(() => {
    if (!stopped) announce().catch(warn);
  });
  const schedule = coalesced(() => {
    if (!stopped) syncReminders();
  });
  const clear = (thread: string) => notifier.clearThread(thread).catch(warn);

  const stops = [
    mesh.on('direct_received', e => {
      if (!stopped) onDirect(notifier, screen, e).catch(warn);
    }),
    mesh.on('chat_received', e => {
      if (!stopped) onChat(notifier, screen, e).catch(warn);
    }),
    useFriends.subscribe(look),
    useCircles.subscribe((state, previous) => {
      look();
      if (
        state.circles !== previous.circles ||
        state.loaded !== previous.loaded
      )
        schedule();
    }),
    useEvents.subscribe((state, previous) => {
      if (state.byCircle === previous.byCircle) return;
      look();
      schedule();
    }),
    useLibrary.subscribe((state, previous) => {
      if (
        state.sessions !== previous.sessions ||
        state.loaded !== previous.loaded
      )
        schedule();
    }),
    useLoans.subscribe((state, previous) => {
      if (state.loans === previous.loans) return;
      look();
      schedule();
    }),
    useNotificationPrefs.subscribe(schedule),
    useIdentity.subscribe((state, previous) => {
      if (state.phase === 'onboarding' && previous.phase !== 'onboarding') {
        // Nothing with the old names may arrive after Reset this phone.
        scheduling = scheduling
          .then(async () => {
            await notifier.clearAll();
            await notifier.setBadge(0);
          })
          .catch(warn);
        look();
      } else if (
        state.phase !== previous.phase ||
        state.meshStatus !== previous.meshStatus
      )
        schedule();
    }),
    useBloom.subscribe(look),
    usePeople.subscribe(look),
    useNoticeState.subscribe(look),
    useDirect.subscribe((state, previous) => {
      if (state.peer && state.peer !== previous.peer)
        clear(threadOf('direct', state.peer));
      look();
    }),
    useChat.subscribe((state, previous) => {
      if (state.circleId && state.circleId !== previous.circleId)
        clear(threadOf('circle', state.circleId));
    }),
  ];
  const appState = AppState.addEventListener('change', next => {
    if (next === 'active') schedule();
  });
  look();
  schedule();

  return () => {
    stopped = true;
    appState.remove();
    for (const stop of stops) stop();
  };
}
