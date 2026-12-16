// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Find online: searching Open Library by a book's title and author, as Settings allows, then
 * fetching the cover of the result you pick. Shared by adding and editing a book.
 */
import { useState } from 'react';

import { bookLookup } from '../../data/bookLookup';
import type { FoundBook } from '../../domain/bookLookup';
import {
  SEARCH_CONSENT,
  type ConsentPrompt,
  LOOKUPS_OFF,
  confirmLookup,
  explainLookupsOff,
  lookupFailureText,
  offlineText,
  useLookupConsent,
} from '../lookupConsent';

export function useFindOnline() {
  const consent = useLookupConsent();
  const [results, setResults] = useState<FoundBook[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function find(title: string, author: string): Promise<void> {
    setNote(null);
    if (title.trim() === '') {
      setNote('Enter the title first.');
      return;
    }
    const online = await bookLookup()
      .online()
      .catch(() => false);
    if (!online) {
      setNote(offlineText('fill'));
      return;
    }
    if (consent.choice === 'never') {
      setNote(LOOKUPS_OFF);
      explainLookupsOff();
      return;
    }
    if (!(await confirmLookup(consent, SEARCH_CONSENT))) return;
    setFinding(true);
    try {
      const found = await bookLookup().search(title, author);
      if (found.length === 0)
        setNote(
          "Open Library didn't find that title. Check the spelling, or fill it in yourself.",
        );
      else setResults(found);
    } catch (error) {
      setNote(lookupFailureText(error, 'fill'));
    } finally {
      setFinding(false);
    }
  }

  /** Online and allowed, asking with `prompt` when Settings says to ask; says why not. */
  async function mayLookUp(prompt: ConsentPrompt): Promise<boolean> {
    setNote(null);
    if (consent.choice === 'never') return false;
    const isOnline = await bookLookup()
      .online()
      .catch(() => false);
    if (!isOnline) {
      setNote(offlineText('later'));
      return false;
    }
    return confirmLookup(consent, prompt);
  }

  /**
   * The cover of a picked result, or null if Open Library has none. Throws when it couldn't be
   * downloaded (2026-12-16).
   */
  async function coverOf(found: FoundBook): Promise<string | null> {
    return found.coverId ? bookLookup().cover(found.coverId) : null;
  }

  return {
    /** Off when Settings says never. */
    allowed: consent.choice !== 'never',
    results,
    finding,
    note,
    setNote,
    find,
    coverOf,
    mayLookUp,
    close: () => setResults(null),
  };
}

/** "Dune · Frank Herbert · 604 pages": a result as the pick list shows it. */
export function resultLine(found: FoundBook): string {
  return [
    found.title,
    found.author,
    found.totalPages ? `${found.totalPages} pages` : null,
    // Found by the title alone (0.11.0): the author may not be the one asked for.
    found.titleOnly ? 'same title, check the author' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
