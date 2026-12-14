// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Visible nearby (0.12.0, the user's choice; off by default): while it is on, a phone sends each
 * phone that comes into range a hello, as one encrypted direct message, so people nearby show by
 * name rather than as "Someone nearby". It carries a profile's name, emoji and colour, and when it
 * was sent: nothing else. A phone only takes hellos while its own is on.
 */
import { cleanName } from './people';
import { parseLook } from './profile';
import type { ProfileLook } from './profile';

/** At most one hello to the same phone this often. */
export const HELLO_EVERY_MS = 10 * 60_000;
/**
 * A hello older than this is dropped. The SDK keeps a direct message for a phone that left until
 * it returns (no expiry in `SendMessageParams`), so an old hello is stale by the time it lands.
 * An hour since 2026-12-05: hellos go at Low priority, behind real messages, so they can wait.
 */
export const HELLO_MAX_AGE_MS = 60 * 60_000;
/** Clocks on two phones differ a little. */
const CLOCK_SKEW_MS = 60_000;

export interface Hello {
  name: string;
  look: ProfileLook;
  at: number;
}

export function encodeHello(hello: Hello): string {
  return JSON.stringify({
    rc: 'hello',
    v: 1,
    name: hello.name,
    symbol: hello.look.symbol ?? '',
    colour: hello.look.colour ?? '',
    at: hello.at,
  });
}

/** True for any hello, fresh or not, so a stale one is never stored as chat. */
export function isHello(body: string): boolean {
  if (!body.startsWith('{')) return false;
  try {
    const value = JSON.parse(body) as { rc?: unknown };
    return value?.rc === 'hello';
  } catch {
    return false;
  }
}

/** A fresh, well-formed hello, or null. */
export function decodeHello(body: string, now: number): Hello | null {
  if (!isHello(body)) return null;
  const value = JSON.parse(body) as Record<string, unknown>;
  const name = cleanName(typeof value.name === 'string' ? value.name : null);
  const at = value.at;
  if (!name || typeof at !== 'number' || !Number.isFinite(at)) return null;
  if (at > now + CLOCK_SKEW_MS || now - at > HELLO_MAX_AGE_MS) return null;
  return { name, look: parseLook(value.symbol, value.colour), at };
}

/** Whether to say hello to a phone last greeted at `lastSent`. */
export function shouldSayHello(
  lastSent: number | undefined,
  now: number,
): boolean {
  return lastSent === undefined || now - lastSent >= HELLO_EVERY_MS;
}
