// SPDX-License-Identifier: AGPL-3.0-or-later
import { ulid } from 'ulid';
import { create } from 'zustand';

import {
  applySdkStatus,
  insertOutbound,
  linkOutboundIds,
  listMessages,
  setMessageStatus,
} from '../data/messages';
import type { StoredMessage } from '../data/messages';
import type { Db } from '../data/schema';
import { listChatUnread, markChatRead } from '../data/circles';
import { chatGuardBook } from '../domain/circleBooks';
import { encodeChat, ownMemberDoc } from '../domain/docs';
import { memberLogFromDoc } from '../domain/memberDoc';
import type { ChatEnvelope } from '../domain/types';
import type { ChatStatus } from '../mesh/MeshService';
import { earnBloom } from './bloom';
import { meshReady } from './identity';
import { useCircles } from './circles';
import { askToNotify } from './notifyPermission';
import { EarlyStatuses } from './earlyStatuses';
import { services } from './services';

const QUOTE_CHARS = 120;

interface SendOptions {
  chapter?: string;
  replyTo?: StoredMessage;
  /** Hide it from everyone until they tap it. */
  spoiler?: boolean;
}

interface ChatState {
  circleId: string | null;
  /** The circle book whose chat is open, or null for the circle's own chat. */
  bookId: string | null;
  messages: StoredMessage[];
  /** False until this chat's history has been read from the phone. */
  loaded: boolean;
  /** Your page in the chat's book; the circle's own chat guards by its main book. */
  readerPage: number;
  /** The active circle's unread messages per chat: by circle book id, '' for its own chat. */
  unread: Record<string, number>;
  open(circleId: string, bookId?: string | null): Promise<void>;
  /** Recounts the active circle's unread messages per chat. */
  refreshUnread(): Promise<void>;
  close(): void;
  reload(): Promise<void>;
  send(text: string, options?: SendOptions): Promise<void>;
}

/** Your page in the book that guards a chat, from your own log in the circle. */
export async function readOwnPage(
  circle: string,
  bookId: string | null,
): Promise<number> {
  const { mesh } = services();
  const me = mesh.address();
  if (!me) return 0;
  const doc = await mesh
    .docJson(circle, ownMemberDoc(me, me))
    .catch(() => null);
  return memberLogFromDoc(doc, chatGuardBook(bookId)).page;
}

/**
 * How long a circle message may stay "Sending" before it reads "Sends when they're nearby"
 * (2026-12-05): the SDK holds a group message until a member is in range.
 */
export const WAITING_AFTER_MS = 15_000;

/** Statuses that arrived before sendChat returned the ids they refer to. */
const earlyStatuses = new EarlyStatuses();

export const useChat = create<ChatState>()((set, get) => ({
  circleId: null,
  bookId: null,
  messages: [],
  loaded: false,
  readerPage: 0,
  unread: {},

  async refreshUnread() {
    const circle = useCircles.getState().activeCircleId;
    const { mesh, db } = services();
    if (!circle) {
      set({ unread: {} });
      return;
    }
    const unread = await listChatUnread(await db, circle, mesh.address() ?? '');
    if (useCircles.getState().activeCircleId === circle) set({ unread });
  },

  async open(circleId, bookId = null) {
    set({ circleId, bookId, messages: [], loaded: false });
    const readerPage = await readOwnPage(circleId, bookId);
    if (get().circleId === circleId && get().bookId === bookId)
      set({ readerPage });
    await get().reload();
  },

  close() {
    set({ circleId: null, bookId: null, messages: [], loaded: false });
  },

  async reload() {
    const circle = get().circleId;
    const bookId = get().bookId;
    if (!circle) return;
    const database = await services().db;
    const messages = await listMessages(database, circle, bookId);
    await markChatRead(database, circle, bookId);
    if (get().circleId === circle && get().bookId === bookId)
      set({ messages, loaded: true });
    await useCircles.getState().refresh();
    await get().refreshUnread();
  },

  async send(text, options = {}) {
    await meshReady();
    const circle = get().circleId;
    const bookId = get().bookId;
    const body = text.trim();
    if (!circle || body === '') return;
    const { mesh, db } = services();
    const me = mesh.address();
    if (!me) return;
    const database = await db;

    const replied = options.replyTo;
    const quote = replied
      ? { sender: replied.sender, text: replied.text.slice(0, QUOTE_CHARS) }
      : undefined;
    // A reply quotes text from `replied`, so it must be guarded at least as far along as that message.
    const page = Math.max(get().readerPage, replied?.page ?? 0);
    const chapter = options.chapter?.trim() || undefined;

    const envelope: ChatEnvelope = { v: 1, text: body, page };
    if (chapter) envelope.chapter = chapter;
    if (quote) envelope.quote = quote;
    if (bookId) envelope.book = bookId;
    if (options.spoiler) envelope.spoiler = true;

    const id = ulid(Date.now(), Math.random); // React Native has no crypto source for the default
    await insertOutbound(database, {
      id,
      circleId: circle,
      sender: me,
      text: body,
      page,
      chapter: chapter ?? null,
      replyTo: replied?.id ?? null,
      quote: quote ?? null,
      ts: Date.now(),
      status: 'pending',
      bookId,
      spoiler: options.spoiler === true,
    });
    await get().reload();

    const waiting = setTimeout(() => {
      markWaiting(database, id)
        .then(() => get().reload())
        .catch(error => console.warn('[chat]', error));
    }, WAITING_AFTER_MS);
    try {
      const sdkIds = await mesh
        .sendChat(circle, encodeChat(envelope), replied?.id)
        .finally(() => clearTimeout(waiting));
      await linkOutboundIds(database, id, sdkIds);
      await markSent(database, id);
      for (const sdkId of sdkIds) {
        const early = earlyStatuses.take(sdkId);
        if (early) {
          await applySdkStatus(database, sdkId, early);
        }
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
}));

/** "Sends when they're nearby", only while the message is still sending. */
async function markWaiting(database: Db, id: string): Promise<void> {
  await database.execute(
    "UPDATE messages SET status = 'waiting' WHERE id = ? AND status = 'pending'",
    [id],
  );
}

/** Sent, unless a later status (delivered) already came. */
async function markSent(database: Db, id: string): Promise<void> {
  await database.execute(
    "UPDATE messages SET status = 'sent' WHERE id = ? AND status IN ('pending', 'waiting')",
    [id],
  );
}

async function onStatus(messageId: string, status: ChatStatus): Promise<void> {
  const database = await services().db;
  const known = await applySdkStatus(database, messageId, status);
  if (!known) {
    // Keep the most informative status while waiting for the id.
    earlyStatuses.hold(messageId, status);
    return;
  }
  await useChat.getState().reload();
}

/** Registers listeners. Call once, before the mesh starts. */
export function attachChat(): void {
  const { mesh } = services();
  const report = (error: unknown) => console.warn('[chat]', error);
  mesh.on('chat_received', e => {
    if (e.circle === useChat.getState().circleId)
      useChat.getState().reload().catch(report);
    else if (e.circle === useCircles.getState().activeCircleId)
      useChat.getState().refreshUnread().catch(report);
  });
  useCircles.subscribe((state, previous) => {
    if (state.activeCircleId !== previous.activeCircleId)
      useChat.getState().refreshUnread().catch(report);
  });
  mesh.on('chat_status', e => {
    onStatus(e.messageId, e.status).catch(report);
  });
}
