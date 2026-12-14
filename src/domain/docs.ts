// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ChatEnvelope, DataValue } from './types';

export const CIRCLE_DOC = 'room';
export const EVENTS_DOC = 'events';
export const RSVP_DOC = 'rsvp';

export const META_COLLECTION = 'meta';
/** The admin-written key in `meta` that names the circle's binding. */
export const PALETTE_KEY = 'palette';
export const ITEMS_COLLECTION = 'items';
export const RESPONSES_COLLECTION = 'responses';
export const PROFILE_COLLECTION = 'profile';
export const NOW_COLLECTION = 'now';
export const SESSIONS_COLLECTION = 'sessions';
export const WEEKS_COLLECTION = 'weeks';
export const DAYS_COLLECTION = 'days';

export const hiddenKey = (address: string): string => `hidden.${address}`;

export const memberDocName = (address: string): string => `p.${address}`;

/** Whose member doc this is, or null for any other doc. */
export const memberOfDoc = (doc: string): string | null =>
  doc.startsWith('p.') && doc.length > 2 ? doc.slice(2) : null;

export const rsvpKey = (eventId: string, n: number, address: string): string =>
  `${eventId}.${n}.${address}`;

export const checkInKey = (
  eventId: string,
  n: number,
  address: string,
): string => `${rsvpKey(eventId, n, address)}.in`;

/** Written by the host: when they opened check-in for an occurrence (epoch ms), or 0 once closed. */
export const checkInOpenKey = (
  eventId: string,
  n: number,
  host: string,
): string => `${rsvpKey(eventId, n, host)}.open`;

export interface ParsedRsvpKey {
  eventId: string;
  n: number;
  address: string;
  checkIn: boolean;
  open: boolean;
}

export function parseRsvpKey(key: string): ParsedRsvpKey | null {
  const [eventId, n, address, suffix, ...rest] = key.split('.');
  if (!eventId || !n || !address || rest.length > 0) return null;
  if (!/^\d+$/.test(n)) return null;
  if (suffix !== undefined && suffix !== 'in' && suffix !== 'open') return null;
  return {
    eventId,
    n: Number(n),
    address,
    checkIn: suffix === 'in',
    open: suffix === 'open',
  };
}

function assertOwn(localAddress: string, target: string): void {
  if (localAddress !== target)
    throw new Error("Cannot write another member's data");
}

/** The member doc name for a write. Throws unless the target is the local member. */
export function ownMemberDoc(localAddress: string, target: string): string {
  assertOwn(localAddress, target);
  return memberDocName(target);
}

/** The RSVP key for a write. Throws unless the target is the local member. */
export function ownRsvpKey(
  localAddress: string,
  eventId: string,
  n: number,
  target: string,
): string {
  assertOwn(localAddress, target);
  return rsvpKey(eventId, n, target);
}

/** The check-in key for a write. Throws unless the target is the local member. */
export function ownCheckInKey(
  localAddress: string,
  eventId: string,
  n: number,
  target: string,
): string {
  assertOwn(localAddress, target);
  return checkInKey(eventId, n, target);
}

/** The check-in-open key for a write. Throws unless the local member is the host it names. */
export function ownCheckInOpenKey(
  localAddress: string,
  eventId: string,
  n: number,
  host: string,
): string {
  assertOwn(localAddress, host);
  return checkInOpenKey(eventId, n, host);
}

export function toJsonValue(value: unknown): DataValue {
  return { kind: 'text', value: JSON.stringify(value) };
}

export function fromJsonValue<T>(value: DataValue | null): T | null {
  if (!value || value.kind !== 'text') return null;
  try {
    return JSON.parse(value.value) as T;
  } catch {
    return null;
  }
}

export function encodeChat(envelope: ChatEnvelope): string {
  return JSON.stringify(envelope);
}

/** Reads a chat body. Anything that is not a valid v1 envelope is shown as plain text. */
export function decodeChat(body: string): ChatEnvelope {
  const plain: ChatEnvelope = { v: 1, text: body, page: 0 };
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return plain;
  }
  if (typeof parsed !== 'object' || parsed === null) return plain;
  const { v, text, page, chapter, quote, book, spoiler } = parsed as Record<
    string,
    unknown
  >;
  if (v !== 1 || typeof text !== 'string' || typeof page !== 'number')
    return plain;
  const envelope: ChatEnvelope = { v: 1, text, page };
  if (typeof chapter === 'string') envelope.chapter = chapter;
  if (typeof book === 'string' && book !== '') envelope.book = book;
  if (spoiler === true) envelope.spoiler = true;
  const q = quote as { sender?: unknown; text?: unknown } | null | undefined;
  if (typeof q?.sender === 'string' && typeof q.text === 'string')
    envelope.quote = { sender: q.sender, text: q.text };
  return envelope;
}

const INVITE_PREFIX = 'stoddle:';

export const inviteCode = (address: string): string =>
  `${INVITE_PREFIX}${address}`;

/** Reads a scanned code. Returns the address, or null if it is not a Stoddle code. */
export function parseInviteCode(code: string): string | null {
  if (!code.startsWith(INVITE_PREFIX)) return null;
  const address = code.slice(INVITE_PREFIX.length);
  return address.startsWith('off1') && address.length > 4 ? address : null;
}

const CIRCLE_CODE_PREFIX = `${INVITE_PREFIX}circle:`;
const CIRCLE_CODE_ADMINS = 3;
const CIRCLE_CODE_NAME_LENGTH = 40;
const ADMIN_ADDRESS = /^off1[^,:]+$/;

/** What a circle's QR code carries: enough to ask its admins to add you. */
export interface CircleCode {
  id: string;
  name: string;
  /** The admins a join request goes to; at most three, to keep the code small. */
  admins: string[];
}

const decode = (part: string): string | null => {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
};

/** A circle's QR payload: `stoddle:circle:<id>:<admin>,<admin>:<name>`. */
export function circleCode({ id, name, admins }: CircleCode): string {
  const shortName = Array.from(name)
    .slice(0, CIRCLE_CODE_NAME_LENGTH)
    .join('');
  return `${CIRCLE_CODE_PREFIX}${encodeURIComponent(id)}:${admins
    .slice(0, CIRCLE_CODE_ADMINS)
    .join(',')}:${encodeURIComponent(shortName)}`;
}

/** Reads a scanned circle code. Returns null if it is not one. */
export function parseCircleCode(code: string): CircleCode | null {
  if (!code.startsWith(CIRCLE_CODE_PREFIX)) return null;
  const parts = code.slice(CIRCLE_CODE_PREFIX.length).split(':');
  if (parts.length !== 3) return null;
  const id = decode(parts[0]);
  const name = decode(parts[2]);
  const admins = parts[1].split(',');
  if (!id || name === null) return null;
  if (!admins.every(admin => ADMIN_ADDRESS.test(admin))) return null;
  return { id, name, admins: admins.slice(0, CIRCLE_CODE_ADMINS) };
}

/** Any code the app makes (0.12.0): a person's, or a circle's. */
export type AnyCode =
  | { kind: 'person'; address: string }
  | { kind: 'circle'; circle: CircleCode };

/** Reads any scanned code: one scanner for people and circles. Null if it is not ours. */
export function parseAnyCode(code: string): AnyCode | null {
  const circle = parseCircleCode(code);
  if (circle) return { kind: 'circle', circle };
  const address = parseInviteCode(code);
  return address ? { kind: 'person', address } : null;
}

const JOIN_PREFIX = 'stoddle-join:';

/** The connection request message that asks an admin to add you to a circle. */
export const joinRequestMessage = (circleId: string): string =>
  `${JOIN_PREFIX}${circleId}`;

/** Returns the circle a connection request asks to join, or null for an ordinary invite. */
export function parseJoinRequest(message: string | null): string | null {
  if (!message?.startsWith(JOIN_PREFIX)) return null;
  const id = message.slice(JOIN_PREFIX.length);
  return id.length > 0 ? id : null;
}

/** An address short enough to show in place of a name that hasn't synced yet. */
export function shortAddress(address: string): string {
  return address.length > 14
    ? `${address.slice(0, 8)}…${address.slice(-4)}`
    : address;
}

export function isSpoiler(messagePage: number, readerPage: number): boolean {
  return messagePage > readerPage;
}

/** Whether a message from someone else starts hidden: its sender flagged it, or it's from further on. */
export function hidesMessage(
  message: { page: number; spoiler: boolean },
  readerPage: number,
): boolean {
  return message.spoiler || isSpoiler(message.page, readerPage);
}
