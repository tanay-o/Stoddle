// SPDX-License-Identifier: AGPL-3.0-or-later
/** The words for an Open Library lookup that failed, so each cause reads differently. */

/** `busy`: Open Library asked for fewer requests for a while (it answered 429 or 503). */
export type LookupFailure =
  | 'offline'
  | 'timeout'
  | 'server'
  | 'network'
  | 'busy';
/**
 * What a `busy` answer was (2026-12-16): Open Library busy (503), its request limit reached (429),
 * or the covers server's limit for covers by ISBN reached.
 */
export type BusyReason = 'busy' | 'limit' | 'isbnLimit';

const BUSY_TEXT: Record<BusyReason, string> = {
  busy: 'Open Library is busy.',
  limit: "Open Library's request limit was reached.",
  isbnLimit: "Open Library's limit for covers by ISBN was reached.",
};
export type Connection = 'wifi' | 'cellular' | 'other' | 'offline' | 'unknown';

/** What the reader can do next: fill the details in, or try again (later). */
export type LookupTail = 'fill' | 'later';

export interface LookupErrorText {
  text: string;
  /** The phone's Settings may fix it: offer Open Settings. */
  settings: boolean;
}

const TAIL: Record<LookupTail, string> = {
  fill: 'Fill in the details yourself.',
  later: 'Try again later.',
};

export function lookupErrorText(
  failure: LookupFailure,
  tail: LookupTail,
  connection: Connection,
  os: string,
  busy: BusyReason = 'busy',
): LookupErrorText {
  switch (failure) {
    case 'offline':
      return {
        text:
          tail === 'fill'
            ? "You're offline, so fill in the details yourself."
            : "You're offline. Connect to Wi-Fi or mobile data, then try again.",
        settings: false,
      };
    case 'timeout':
      return {
        text: `Open Library took too long to answer. ${
          tail === 'fill' ? TAIL.fill : 'Try again.'
        }`,
        settings: false,
      };
    case 'server':
      return {
        text: `Open Library isn't answering right now. ${TAIL[tail]}`,
        settings: false,
      };
    case 'busy':
      return {
        text: `${BUSY_TEXT[busy]} ${
          tail === 'fill' ? TAIL.fill : 'Try again in a few minutes.'
        }`,
        settings: false,
      };
    case 'network':
      // iOS can switch off mobile data for one app; the request then fails while connected.
      if (os === 'ios' && connection === 'cellular') {
        return {
          text: "Stoddle couldn't go online. Check that Stoddle may use mobile data in Settings.",
          settings: true,
        };
      }
      return {
        text: `Stoddle couldn't go online. Check your connection. ${TAIL[tail]}`,
        settings: false,
      };
  }
}
