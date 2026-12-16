// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which books still show their binding, and why (Settings → Covers, user's decision 2026-12-15:
 * "a binding is never appreciated; it should always have a cover"). Every book counts, Stoddle
 * picks included, and a binding is never "done": each one says why it has no cover yet. Pure.
 */

/**
 * What the last cover lookup for a book did, in this launch. `limited`: Open Library's request
 * limit was reached; `isbnLimited`: the covers server's limit for covers by ISBN (2026-12-16).
 */
export type CoverOutcome =
  | 'notFound'
  | 'unreachable'
  | 'limited'
  | 'isbnLimited';

export type BindingReason = CoverOutcome | 'takenOff' | 'waiting';

export interface Binding {
  id: string;
  title: string;
  author: string;
  reason: BindingReason;
}

/** Each book with no cover, in library order, with why. */
export function bindings(
  books: readonly { id: string; title: string; author: string }[],
  covers: Readonly<Record<string, string>>,
  outcomes: Readonly<Record<string, CoverOutcome>>,
  takenOff: ReadonlySet<string>,
): Binding[] {
  return books
    .filter(book => !covers[book.id])
    .map(book => ({
      id: book.id,
      title: book.title,
      author: book.author,
      reason: takenOff.has(book.id)
        ? 'takenOff'
        : outcomes[book.id] ?? 'waiting',
    }));
}

/** The reason as the Covers page shows it under the book. */
export function bindingReasonText(
  reason: BindingReason,
  never: boolean,
): string {
  switch (reason) {
    case 'takenOff':
      return 'You took its cover off.';
    case 'notFound':
      return 'Not on Open Library yet: Stoddle keeps looking.';
    case 'unreachable':
      return "Open Library couldn't be reached: Stoddle tries again.";
    case 'limited':
      return "Open Library's request limit was reached: Stoddle tries again in a few minutes.";
    case 'isbnLimited':
      return "Open Library's limit for covers by ISBN was reached: Stoddle tries again in a few minutes.";
    case 'waiting':
      return never
        ? 'Internet lookups is set to Never.'
        : 'Waiting to be looked up.';
  }
}
