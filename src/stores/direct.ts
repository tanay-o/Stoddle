// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Messages in People (0.10.0): the inbox of every conversation (each circle, and each person you
 * have messages with), the direct conversation that is open, and sending, blocking and deleting.
 * Anyone nearby can be messaged (the user's call, 2026-11-25); a blocked person's messages are
 * dropped on arrival, here and in the SDK.
 */
import { ulid } from 'ulid';
import { create } from 'zustand';

import {
  deleteConversation,
  deleteDirect,
  inbox,
  insertOutboundDirect,
  listBlocked,
  listDirect,
  markDirectRead,
  sdkIdsOf,
  setBlocked,
} from '../data/direct';
import type { DirectMessage, InboxRow } from '../data/direct';
import {
  applySdkStatus,
  linkOutboundIds,
  setMessageStatus,
} from '../data/messages';
import { isDemoPerson } from '../domain/demo';
import { encodeChat } from '../domain/docs';
import type { ChatEnvelope } from '../domain/types';
import type { ChatStatus } from '../mesh/MeshService';
import { noteArrival } from './arrivals';
import { earnBloom } from './bloom';
import { meshReady, useIdentity } from './identity';
import { noteMessage } from './people';
import { askToNotify } from './notifyPermission';
import { EarlyStatuses } from './earlyStatuses';
import { services } from './services';

const QUOTE_CHARS = 120;
const warn = (error: unknown) => console.warn('[direct]', error);

interface DirectState {
  inbox: InboxRow[];
  blocked: string[];
  /** The person whose conversation is open. */
  peer: string | null;
  messages: DirectMessage[];
  loaded: boolean;
  refresh(): Promise<void>;
  open(peer: string): Promise<void>;
  close(): void;
  reload(): Promise<void>;
  send(
    text: string,
    options?: { replyTo?: DirectMessage; spoiler?: boolean },
  ): Promise<void>;
  /**
   * Takes back a message this phone still holds, out of the chat too. False when it has gone: then it
   * stays. A copy already on its way may still arrive.
   */
  takeBack(id: string): Promise<boolean>;
  block(peer: string): Promise<void>;
  unblock(peer: string): Promise<void>;
  /** Deletes the conversation on this phone. */
  remove(peer: string): Promise<void>;
  reset(): void;
}

const EMPTY = {
  inbox: [],
  blocked: [],
  peer: null,
  messages: [],
  loaded: false,
};

/** Statuses that arrived before `sendDirect` returned the id they refer to. */
const earlyStatuses = new EarlyStatuses();

export const useDirect = create<DirectState>()((set, get) => ({
  ...EMPTY,

  async refresh() {
    const { mesh, db } = services();
    const me = mesh.address();
    // Until the phone knows its address, your own messages would count as unread.
    if (!me) return;
    const database = await db;
    const [rows, blocked] = await Promise.all([
      inbox(database, me),
      listBlocked(database),
    ]);
    set({
      inbox: rows,
      blocked,
    });
  },

  async open(peer) {
    set({ peer, messages: [], loaded: false });
    await get().reload();
  },

  close() {
    set({ peer: null, messages: [], loaded: false });
  },

  async reload() {
    const peer = get().peer;
    if (peer) {
      const database = await services().db;
      const messages = await listDirect(database, peer);
      await markDirectRead(database, peer);
      if (get().peer === peer) set({ messages, loaded: true });
    }
    await get().refresh();
  },

  async send(text, options = {}) {
    await meshReady();
    const peer = get().peer;
    const body = text.trim();
    if (!peer || body === '') return;
    const { mesh, db } = services();
    const me = mesh.address();
    if (!me) return;
    const database = await db;
    const replied = options.replyTo;
    const quote = replied
      ? { sender: replied.sender, text: replied.text.slice(0, QUOTE_CHARS) }
      : undefined;
    const envelope: ChatEnvelope = { v: 1, text: body, page: 0 };
    if (quote) envelope.quote = quote;
    if (options.spoiler) envelope.spoiler = true;

    const id = ulid(Date.now(), Math.random);
    await insertOutboundDirect(database, {
      id,
      peer,
      sender: me,
      text: body,
      replyTo: replied?.id ?? null,
      quote: quote ?? null,
      ts: Date.now(),
      status: 'pending',
      spoiler: options.spoiler === true,
    });
    await get().reload();
    try {
      const sdkId = await mesh.sendDirect(
        peer,
        encodeChat(envelope),
        { replyTo: replied?.id, priority: 'high' },
      );
      await linkOutboundIds(database, id, [sdkId]);
      await setMessageStatus(database, id, 'sent');
      const early = earlyStatuses.take(sdkId);
      if (early) {
        await applySdkStatus(database, sdkId, early);
      }
    } catch (error) {
      await setMessageStatus(database, id, 'failed');
      await get().reload();
      throw error;
    }
    await get().reload();
    await earnBloom({ kind: 'chat', messageId: id });
    askToNotify();
  },

  async takeBack(id) {
    const { mesh, db } = services();
    const database = await db;
    const peer = get().messages.find(m => m.id === id)?.peer;
    if (!peer) return false;
    // A made-up person's message was never given to the mesh.
    let held = isDemoPerson(peer);
    if (!held) {
      await meshReady();
      for (const sdkId of await sdkIdsOf(database, id))
        if (await mesh.cancelMessage(sdkId)) held = true;
    }
    if (held) await deleteDirect(database, id);
    await get().reload();
    return held;
  },

  async block(peer) {
    const { mesh, db } = services();
    await setBlocked(await db, peer, true, Date.now());
    await mesh.block(peer).catch(warn);
    await get().refresh();
  },

  async unblock(peer) {
    const { mesh, db } = services();
    await setBlocked(await db, peer, false, Date.now());
    await mesh.unblock(peer).catch(warn);
    await get().refresh();
  },

  async remove(peer) {
    await deleteConversation(await services().db, peer);
    if (get().peer === peer) set({ messages: [] });
    await get().refresh();
  },

  reset() {
    earlyStatuses.clear();
    set(EMPTY);
  },
}));

async function onStatus(sdkId: string, status: ChatStatus): Promise<void> {
  const known = await applySdkStatus(await services().db, sdkId, status);
  if (!known) {
    earlyStatuses.hold(sdkId, status);
    return;
  }
  await useDirect.getState().reload();
}

/** Registers listeners. Call once, before the mesh starts. */
export function attachDirect(): void {
  const { mesh } = services();
  const state = () => useDirect.getState();
  state().refresh().catch(warn);
  mesh.on('direct_received', e => {
    noteMessage(e.sender, e.ts).catch(warn);
    noteArrival();
    (e.sender === state().peer ? state().reload() : state().refresh()).catch(
      warn,
    );
  });
  // A circle message moves its circle up the inbox.
  mesh.on('chat_received', () => {
    state().refresh().catch(warn);
  });
  mesh.on('chat_status', e => {
    onStatus(e.messageId, e.status).catch(warn);
  });
  mesh.on('identity_ready', () => {
    state().refresh().catch(warn);
  });
  useIdentity.subscribe((now, previous) => {
    if (now.phase === 'ready' && previous.phase !== 'ready')
      state().refresh().catch(warn);
    if (now.phase === 'onboarding' && previous.phase !== 'onboarding')
      state().reset();
  });
}
